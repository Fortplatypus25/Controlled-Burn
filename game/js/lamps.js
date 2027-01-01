// Many small lights: street lamps, porch lamps, shop windows, headlights and every fire. The 255 most important ones near the camera go into a grid of
// 8 m squares, so each pixel only asks for the few lights that reach it. Lamps follow the hour; the same rules are used by the bulbs and windows in kit.js
import { hypot } from './num.js';
import * as THREE from 'three';
import { shared, clamp, lerp, time } from './core.js'; import { day } from './day.js'; import { kit } from './kit.js';
const N = 64, C = 8, ids = new Uint32Array(N * N * 4), cnt = new Uint8Array(N * N), D = new Float32Array(256 * 5 * 4);
const tLG = new THREE.DataTexture(ids, N, N, THREE.RGBAIntegerFormat, THREE.UnsignedIntType); tLG.internalFormat = 'RGBA32UI'; tLG.minFilter = tLG.magFilter = THREE.NearestFilter;
const tLD = new THREE.DataTexture(D, 256, 5, THREE.RGBAFormat, THREE.FloatType); tLD.minFilter = tLD.magFilter = THREE.NearestFilter;
const fr = x => x - Math.floor(x); export const h11 = n => { let p = fr(n * .1031); p *= p + 33.33; p *= p + p; return fr(p); };
const ss = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
/** how far a shop with this seed is open: 0 closed, 1 open */
export const shopOpen = s => { const k = s * 91 + 3; return ss(7.4, 7.8, day.h + h11(k) * .6) * (1 - ss(20.6, 21.4, day.h + h11(k * 3.1) * 1.4)); };
/** brightness of a lamp with switch sw and seed s at this hour */
export function lampOn(sw, s) { const h = day.h, d = day.lamps; switch (sw) { case 0: return d; case 1: return Math.max(shopOpen(s), .1) * d; case 3: return h11(s * 77) <= .62 && h + (h < 12 ? 24 : 0) <= 23.4 + h11(s * 31) * 2 ? d : 0; case 4: return Math.abs(fr(time.t * .55) - .5) > .47 ? 1 : 0; case 8: return d * (fr(Math.sin(Math.floor(time.t * 9)) * 431) > .06 ? 1 : 0); case 9: return d * (h > 18.4 || h < 1 ? 1 : 0) * (.75 + .25 * Math.sin(time.t * 3.1 + Math.sin(time.t * 1.7) * 3)); case 10: return Math.max(shopOpen(s), .1); case 13: return d; case 12: return .75 + .25 * Math.sin(time.t * 11 + s * 40) * Math.sin(time.t * 6.3); default: return 1; } }
const cells = new Map(); let known = 0; const key = (x, z) => ((z + 2048) >> 5) * 128 + ((x + 2048) >> 5);
const sort = () => { for (; known < kit.lamps.length; known++) { const l = kit.lamps[known], k = key(l.x, l.z); let c = cells.get(k); if (!c) cells.set(k, c = []); c.push(l); } };
const dyn = Array.from({ length: 220 }, () => ({ x: 0, y: 0, z: 0, r: 1, a: 0, b: 0, c: 0, dir: null, dx: 0, dy: 0, dz: 0, co: -2, ci: 0, w: 0 })); let nd = 0;
/** called once per simulated step: the lights asked for during a step stay on until the next one, also while the game is paused */
export function clearGlow() { nd = 0; }
/** a light for this frame only: place, reach, colour; with a direction and the cosines of its cone for headlights */
export function glow(x, y, z, r, a, b, c, dx, dy, dz, co, ci) { if (nd >= dyn.length || !(a + b + c >= .01 && a + b + c < 1e5)) return; /* also turns away NaN: one such light would blacken everything it reaches */ const l = dyn[nd++]; l.x = x; l.y = y; l.z = z; l.r = r; l.a = a; l.b = b; l.c = c; l.co = co ?? -2; l.dx = dx || 0; l.dy = dy || 0; l.dz = dz || 0; l.ci = ci || 0; }
export const lampInfo = { n: 0, dyn: 0, full: 0 }; const pick = []; let gx = 0, gz = 0;
const add = (i, l, a, b, c) => { let o = i * 4; const q = l.box; D[o] = l.x; D[o + 1] = l.y; D[o + 2] = l.z; D[o + 3] = q ? -l.r : l.r; if (q) { D.set(q, o + 3072); D.set(q.b, o + 4096); } o += 1024; D[o] = a; D[o + 1] = b; D[o + 2] = c; D[o + 3] = l.dir || l.co > -2 ? l.co ?? .5 : -2; if (D[o + 3] > -1.5) { o += 1024; const d = l.dir; D[o] = d ? d.x : l.dx; D[o + 1] = d ? d.y : l.dy; D[o + 2] = d ? d.z : l.dz; D[o + 3] = l.ci ?? .8; }
  const x0 = Math.max(0, Math.floor((l.x - l.r - gx) / C)), x1 = Math.min(N - 1, Math.floor((l.x + l.r - gx) / C)), z0 = Math.max(0, Math.floor((l.z - l.r - gz) / C)), z1 = Math.min(N - 1, Math.floor((l.z + l.r - gz) / C)), r2 = l.r * l.r;
  for (let j = z0; j <= z1; j++) for (let k = x0; k <= x1; k++) { const px = clamp(l.x, gx + k * C, gx + k * C + C) - l.x, pz = clamp(l.z, gz + j * C, gz + j * C + C) - l.z; if (px * px + pz * pz > r2) continue; if (l.co > -1.5) { const cx = gx + k * C + 4 - l.x, cz = gz + j * C + 4 - l.z; if (cx * l.dx + cz * l.dz < -8) continue; } const q = j * N + k, n = cnt[q]; if (n > 15) { lampInfo.full++; continue; } ids[q * 4 + (n >> 2)] |= i << ((n & 3) * 8); cnt[q] = n + 1; } };
export function tickLamps(cam) {
  sort(); const p = cam.position; gx = Math.floor(p.x / C) * C - N * C / 2; gz = Math.floor(p.z / C) * C - N * C / 2; ids.fill(0); cnt.fill(0); lampInfo.full = 0; pick.length = 0; let i = 1;
  for (let k = 0; k < nd; k++) { const l = dyn[k]; l.w = (l.a + l.b + l.c) * l.r / (6 + hypot(l.x - p.x, l.y - p.y, l.z - p.z)); pick.push(l); } pick.sort((a, b) => b.w - a.w); lampInfo.dyn = pick.length;
  for (const l of pick) { if (i > 150) break; add(i++, l, l.a, l.b, l.c); } pick.length = 0;
  const inside = lerp(1.5, 1, day.night), k0 = (p.x + 1808) >> 5, k1 = (p.x + 2288) >> 5, j0 = (p.z + 1808) >> 5, j1 = (p.z + 2288) >> 5; for (let j = Math.max(0, j0); j <= Math.min(127, j1); j++) for (let k = Math.max(0, k0); k <= Math.min(127, k1); k++) { const c = cells.get(j * 128 + k); if (c) for (const l of c) { const it = l.of; if (it && (it.gone || it.dark)) continue; const e = hypot(l.x - p.x, l.y - p.y, l.z - p.z); if (l.sw >= 10 && e > 60 || l.sw !== 4 && l.sw < 9 && day.lamps < .01) continue; const o = lampOn(l.sw, l.seed) * (l.sw >= 10 && l.sw !== 13 ? inside : 1.7); if (o < .02) continue; l.o = o; l.w = e - l.r; pick.push(l); } }
  pick.sort((a, b) => a.w - b.w); for (const l of pick) { if (i > 255) break; add(i++, l, l.c[0] * l.o, l.c[1] * l.o, l.c[2] * l.o); } lampInfo.n = i - 1; tLG.needsUpdate = tLD.needsUpdate = true; shared.tLG.value = tLG; shared.tLD.value = tLD; shared.uLG.value.set(gx, gz, 1 / C, 1); }
