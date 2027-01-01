// The land of Tallow County: heights, land use, trees and everything solid, with a spatial index so that each question only looks at what is near
import { hypot } from './num.js';
import * as CANNON from 'cannon-es';
import { V3, clamp, lerp, rand } from './core.js';
export const HALF = 2048, NV = 2049;
export const GRASS = 0, LAWN = 1, FOREST = 2, DIRT = 3, SOIL = 4, CORN = 5, WHEAT = 6, STUBBLE = 7, HAY = 8, PASTURE = 9, GRAVEL = 10, ROCK = 11, BED = 12, PAVED = 13, SOY = 14, TALL = 15;
export const land = { H: null, USE: null, FLD: null, C: null, T: null };
const D = import.meta.url.replace(/js\/land\.js.*$/, 'assets/county/');
const unpack = async b => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
export const file = f => fetch(D + f).then(r => { if (!r.ok) throw Error(f); return r; });
export const TC = 32, TN = 128; // trees are sorted into cells of 32 m
export async function loadLand() {
  const [C, bin] = await Promise.all([file('county.json').then(r => r.json()), file('land.bin').then(r => r.arrayBuffer())]); land.C = C;
  const s = {}; await Promise.all(Object.entries(C.sections).map(async ([k, [o, n]]) => { s[k] = await unpack(new Uint8Array(bin, o, n)); }));
  const n = NV, H = land.H = new Float32Array(n * n), q = new Int32Array(n * n), a = s.H0, b = s.H1; // heights were stored as differences to their neighbours
  for (let j = 0, i = 0; j < n; j++) for (let k = 0; k < n; k++, i++) { const z = a[i] | b[i] << 8, d = z >>> 1 ^ -(z & 1); q[i] = j && k ? d + q[i - 1] + q[i - n] - q[i - n - 1] : k ? d + q[i - 1] : j ? d + q[i - n] : C.h0; H[i] = q[i] / 128; }
  land.USE = s.USE; land.FLD = s.FLD;
  const t = s.TREE, N = C.trees, T = land.T = { n: N, x: new Float32Array(N), y: new Float32Array(N), z: new Float32Array(N), k: new Uint8Array(N), s: new Float32Array(N), r: new Uint8Array(N), v: new Uint8Array(N), burn: new Uint8Array(N), at: new Uint32Array(TN * TN + 1) };
  const cell = new Uint16Array(N), cnt = new Uint32Array(TN * TN + 1); for (let i = 0; i < N; i++) { const x = (t[i] | t[i + N] << 8) / 16, z = (t[i + 2 * N] | t[i + 3 * N] << 8) / 16; cell[i] = Math.min(TN - 1, z / TC | 0) * TN + Math.min(TN - 1, x / TC | 0); cnt[cell[i] + 1]++; }
  for (let i = 0; i < TN * TN; i++) cnt[i + 1] += cnt[i]; T.at.set(cnt);
  for (let i = 0; i < N; i++) { const o = cnt[cell[i]]++, x = (t[i] | t[i + N] << 8) / 16 - HALF, z = (t[i + 2 * N] | t[i + 3 * N] << 8) / 16 - HALF; T.x[o] = x; T.z[o] = z; T.y[o] = heightAt(x, z); T.k[o] = t[i + 4 * N]; T.s[o] = t[i + 5 * N] / 128; T.r[o] = t[i + 6 * N]; T.v[o] = t[i + 7 * N]; }
  return land;
}
/** height of the ground, exactly the finest mesh that is drawn */
export function heightAt(x, z) { const H = land.H; x = clamp((x + HALF) * .5, 0, 2047.999); z = clamp((z + HALF) * .5, 0, 2047.999); const i = x | 0, j = z | 0, u = x - i, v = z - j, o = j * NV + i, b = H[o + 1], c = H[o + NV];
  if (u + v < 1) { const a = H[o]; return a + (b - a) * u + (c - a) * v; } const d = H[o + NV + 1]; return d + (c - d) * (1 - u) + (b - d) * (1 - v); }
export function normalAt(x, z, out = new V3()) { return out.set((heightAt(x - 1, z) - heightAt(x + 1, z)) * .5, 1, (heightAt(x, z - 1) - heightAt(x, z + 1)) * .5).normalize(); }
export const useAt = (x, z) => land.USE[clamp((z + HALF) * .5 | 0, 0, 2047) * 2048 + clamp((x + HALF) * .5 | 0, 0, 2047)];
export const fieldAt = (x, z) => land.FLD[clamp((z + HALF) * .5 | 0, 0, 2047) * 2048 + clamp((x + HALF) * .5 | 0, 0, 2047)];
/** the creek runs steadily towards +z, so its middle and water level can be looked up by z */
export function creekAt(z, out = {}) { const K = land.C.creek; let a = 0, b = K.length - 1; while (b - a > 1) { const m = a + b >> 1; if (K[m][1] <= z) a = m; else b = m; } const p = K[a], q = K[b], t = clamp((z - p[1]) / (q[1] - p[1] || 1)); out.x = lerp(p[0], q[0], t); out.y = lerp(p[2], q[2], t) - .35; out.dx = q[0] - p[0]; out.dz = q[1] - p[1]; return out; }
const _k = {};
export function waterAt(x, z) { const P = land.C.pond; if ((x - P[0]) ** 2 + (z - P[1]) ** 2 < 2900) return P[3]; creekAt(z, _k); return Math.abs(x - _k.x) * Math.abs(_k.dz) / hypot(_k.dx, _k.dz) < 7 ? _k.y : -1e9; }

// ---------- spatial index: a grid of buckets over the whole county ----------
export class Grid {
  constructor(cell = 32) { this.c = cell; this.n = Math.ceil(4096 / cell); this.b = new Array(this.n * this.n); this.stamp = 1; this.size = 0; }
  _i(v) { return clamp((v + HALF) / this.c | 0, 0, this.n - 1); }
  add(o) { const a = o._a = this._i(o.x0), b = o._b = this._i(o.z0), c = o._c = this._i(o.x1), d = o._d = this._i(o.z1); for (let j = b; j <= d; j++) for (let i = a; i <= c; i++) (this.b[j * this.n + i] ||= []).push(o); o._in = this; o._s = 0; this.size++; return o; }
  del(o) { if (o._in !== this) return; for (let j = o._b; j <= o._d; j++) for (let i = o._a; i <= o._c; i++) { const l = this.b[j * this.n + i], k = l.indexOf(o); l[k] = l[l.length - 1]; l.pop(); } o._in = null; this.size--; }
  /** call after an object has moved: only touches the buckets when it has crossed into another */
  move(o) { if (o._in === this && o._a === this._i(o.x0) && o._b === this._i(o.z0) && o._c === this._i(o.x1) && o._d === this._i(o.z1)) return; this.del(o); this.add(o); }
  near(x0, z0, x1, z1, out = []) { let n = 0; const s = ++this.stamp, a = this._i(x0), c = this._i(x1), d = this._i(z1); for (let j = this._i(z0); j <= d; j++) for (let i = a; i <= c; i++) { const l = this.b[j * this.n + i]; if (l) for (let k = 0; k < l.length; k++) { const o = l[k]; if (o._s !== s) { o._s = s; if (o.x1 >= x0 && o.x0 <= x1 && o.z1 >= z0 && o.z0 <= z1) out[n++] = o; } } } if (out.length !== n) out.length = n; return out; }
}
// ---------- solid things: boxes and pitched roofs turned about the y axis, and round ones ----------
export const solids = new Grid(16);
function edges(o) { const c = Math.abs(o.c), s = Math.abs(o.s), a = o.hx * c + o.hz * s, b = o.hx * s + o.hz * c; o.x0 = o.x - a; o.x1 = o.x + a; o.z0 = o.z - b; o.z1 = o.z + b; return o; }
/** r = turn in radians; local x,z -> world x + lx*cos + lz*sin, z - lx*sin + lz*cos */
export const boxSolid = (x, y0, z, hx, y1, hz, r = 0, more) => edges({ k: 0, x, z, hx, hz, y0, y1, c: Math.cos(r), s: Math.sin(r), r, ...more });
/** prof: [[-1,y],..,[1,y]] heights across the slope (along local x, or local z when ax=1) */
export const roofSolid = (x, y0, z, hx, hz, r, prof, ax = 0, more) => edges({ k: 1, x, z, hx, hz, y0, y1: Math.max(...prof.map(p => p[1])), c: Math.cos(r), s: Math.sin(r), r, prof, ax, ...more });
export const roundSolid = (x, y0, z, rad, y1, more) => ({ k: 2, x, z, rad, y0, y1, c: 1, s: 0, r: 0, hx: rad, hz: rad, x0: x - rad, x1: x + rad, z0: z - rad, z1: z + rad, ...more });
export const addSolid = o => solids.add(o);
export function delSolid(o) { solids.del(o); if (o.body) { phys.removeBody(o.body); o.body = null; live.delete(o); } }
export function moveSolid(o, x, z, r) { o.x = x; o.z = z; if (r !== undefined) { o.r = r; o.c = Math.cos(r); o.s = Math.sin(r); } edges(o); solids.move(o); }
function topOf(o, lx, lz) { if (o.k !== 1) return o.y1; const P = o.prof, u = clamp((o.ax ? lz / o.hz : lx / o.hx), -1, 1); for (let i = 1; i < P.length; i++) if (u <= P[i][0]) { const a = P[i - 1], b = P[i]; return a[1] + (b[1] - a[1]) * (u - a[0]) / (b[0] - a[0]); } return P[P.length - 1][1]; }
export const TRUNK = [.24, .27, .16, .20, .22, .13, 0, .17], TALLNESS = [13, 14, 15, 17, 19, 5.2, 1.6, 10]; // trunk radius and height of each kind of tree at scale 1
const treeBox = { k: 2, tree: 0, c: 1, s: 0 }, NEARS = [], NEARR = [], NEARG = [];
function trees(x0, z0, x1, z1, f) { const T = land.T, a = clamp((x0 + HALF) / TC | 0, 0, TN - 1), c = clamp((x1 + HALF) / TC | 0, 0, TN - 1), d = clamp((z1 + HALF) / TC | 0, 0, TN - 1); for (let j = clamp((z0 + HALF) / TC | 0, 0, TN - 1); j <= d; j++) for (let i = a; i <= c; i++) for (let k = T.at[j * TN + i], e = T.at[j * TN + i + 1]; k < e; k++) if (T.x[k] > x0 && T.x[k] < x1 && T.z[k] > z0 && T.z[k] < z1) f(k); }
export const treesNear = trees;
const treeSolid = i => { const T = land.T, r = TRUNK[T.k[i]] * T.s[i], b = treeBox; b.tree = i; b.x = T.x[i]; b.z = T.z[i]; b.rad = b.hx = b.hz = r; b.y0 = T.y[i] - 1; b.y1 = T.y[i] + TALLNESS[T.k[i]] * T.s[i] * .7; return b; };

const inv = v => Math.abs(v) < 1e-9 ? 1e9 : 1 / v; let hT, hB, hN = new V3();
function rayBox(b, o, d, pad) { // hT: nearest so far
  const px = o.x - b.x, pz = o.z - b.z; if (b.k === 2) { const R = b.rad + pad, A = d.x * d.x + d.z * d.z, B = px * d.x + pz * d.z, C = px * px + pz * pz - R * R; if (C < 0 && o.y > b.y0 - pad && o.y < b.y1 + pad) return; const q = B * B - A * C;
    if (q > 0 && A > 1e-9) { const t = (-B - Math.sqrt(q)) / A, y = o.y + d.y * t; if (t > 0 && t < hT && y > b.y0 - pad && y < b.y1 + pad) { hT = t; hB = b; hN.set((px + d.x * t) / R, 0, (pz + d.z * t) / R); return; } }
    if (d.y < 0) { const t = (b.y1 + pad - o.y) / d.y; if (t > 0 && t < hT && (px + d.x * t) ** 2 + (pz + d.z * t) ** 2 < R * R) { hT = t; hB = b; hN.set(0, 1, 0); } } return; }
  const c = b.c, s = b.s, ox = px * c - pz * s, oz = px * s + pz * c, dx = d.x * c - d.z * s, dz = d.x * s + d.z * c, ix = inv(dx), iy = inv(d.y), iz = inv(dz); let a = (-b.hx - pad - ox) * ix, e = (b.hx + pad - ox) * ix, t0 = Math.min(a, e), t1 = Math.max(a, e), ax = 0; a = (b.y0 - pad - o.y) * iy; e = (b.y1 + pad - o.y) * iy; let q = Math.min(a, e); if (q > t0) { t0 = q; ax = 1; } t1 = Math.min(t1, Math.max(a, e)); a = (-b.hz - pad - oz) * iz; e = (b.hz + pad - oz) * iz; q = Math.min(a, e); if (q > t0) { t0 = q; ax = 2; } t1 = Math.min(t1, Math.max(a, e));
  if (t1 < Math.max(t0, 0) || t0 >= hT) return;
  if (b.k === 1) { const f = t => o.y + d.y * t - pad - topOf(b, ox + dx * t, oz + dz * t); let u = Math.max(t0, 0), end = Math.min(t1, hT); if (f(u) < 0) { if (t0 <= 0) return; } else { let w = u, ok = false; for (let i = 1; i <= 10; i++) { const t = u + (end - u) * i / 10; if (f(t) < 0) { let lo = w, hi = t; for (let j = 0; j < 9; j++) { const m = (lo + hi) / 2; if (f(m) < 0) hi = m; else lo = m; } w = hi; ok = true; break; } w = t; } if (!ok) return;
      const lx = ox + dx * w, lz = oz + dz * w, g = b.ax ? (topOf(b, lx, lz + .05) - topOf(b, lx, lz - .05)) / .1 : (topOf(b, lx + .05, lz) - topOf(b, lx - .05, lz)) / .1, L = hypot(g, 1); hT = w; hB = b; if (b.ax) hN.set(-g / L * s, 1 / L, -g / L * c); else hN.set(-g / L * c, 1 / L, g / L * s); return; } }
  if (t0 <= 0) return; hT = t0; hB = b; if (ax === 1) hN.set(0, -Math.sign(d.y), 0); else if (ax === 0) { const k = -Math.sign(dx); hN.set(k * c, 0, -k * s); } else { const k = -Math.sign(dz); hN.set(k * s, 0, k * c); } }
/** first thing a ray meets: solids, tree trunks or the ground. d must have length 1 */
export function raycast(o, d, max, pad = 0) {
  hT = max; hB = undefined; const ex = o.x + d.x * max, ez = o.z + d.z * max, n = Math.max(1, Math.ceil(hypot(ex - o.x, ez - o.z) / 24)); // looks along the ray piece by piece, and stops at the first piece with a hit
  for (let i = 0; i < n; i++) { const a = max * i / n, b = max * (i + 1) / n; if (hT < a) break; const x0 = Math.min(o.x + d.x * a, o.x + d.x * b) - pad, x1 = Math.max(o.x + d.x * a, o.x + d.x * b) + pad, z0 = Math.min(o.z + d.z * a, o.z + d.z * b) - pad, z1 = Math.max(o.z + d.z * a, o.z + d.z * b) + pad;
    for (const s of solids.near(x0, z0, x1, z1, NEARR)) if (!s.ghost) rayBox(s, o, d, pad); const T = land.T; trees(x0 - .4, z0 - .4, x1 + .4, z1 + .4, k => { if (T.k[k] === 6 || T.burn[k] > 250) return; rayBox(treeSolid(k), o, d, pad); if (hB === treeBox) hB = { ...treeBox }; }); }
  const f = t => o.y + d.y * t - pad - heightAt(o.x + d.x * t, o.z + d.z * t); let t = 0, a = f(0); if (a > 0) while (t < hT) { const st = Math.max(.4, a * (d.y > 0 ? .8 : .55)), u = Math.min(t + st, hT), b = f(u); if (b <= 0) { let lo = t, hi = u; for (let j = 0; j < 10; j++) { const m = (lo + hi) / 2; if (f(m) <= 0) hi = m; else lo = m; } if (hi < hT) { hT = hi; hB = null; normalAt(o.x + d.x * hi, o.z + d.z * hi, hN); } break; } if (u >= hT) break; t = u; a = b; }
  if (hB === undefined) return null; return { t: hT, n: hN.clone(), p: new V3().copy(o).addScaledVector(d, hT), b: hB };
}
/** highest place to stand at x,z that is not above y */
export function groundAt(x, z, y = 1e9, r = .25) { let g = heightAt(x, z); for (const b of solids.near(x - r, z - r, x + r, z + r, NEARG)) { if (b.y1 <= g || b.ghost) continue; const dx = x - b.x, dz = z - b.z; let t; if (b.k === 2) { if (dx * dx + dz * dz > (b.rad + r) ** 2) continue; t = b.y1; } else { const lx = dx * b.c - dz * b.s, lz = dx * b.s + dz * b.c; if (Math.abs(lx) > b.hx + r || Math.abs(lz) > b.hz + r) continue; t = topOf(b, lx, lz); } if (t <= y + .5 && t > g) g = t; } return g; }
const STEP = .55, EDGE = 1965, _n = new V3();
/** Move an upright capsule. c: {p,v,r,h}. Fills c.ground, c.wall (normal), c.wallTop, c.wallBot, c.on (what it stands on, null = earth). */
export function moveCapsule(c, dt, dyn = true) {
  const n = Math.max(1, Math.ceil(c.v.length() * dt / .28)), s = dt / n, was = c.ground, R = c.r + c.v.length() * dt + .3; c.ground = false; c.wall = null; c.on = null;
  const list = solids.near(c.p.x - R, c.p.z - R, c.p.x + R, c.p.z + R, NEARS), T = land.T, tr = []; trees(c.p.x - R - .4, c.p.z - R - .4, c.p.x + R + .4, c.p.z + R + .4, k => { if (T.k[k] !== 6 && T.burn[k] < 250) tr.push(k); });
  for (let k = 0; k < n; k++) {
    c.p.addScaledVector(c.v, s); const r = c.r, step = was || c.v.y <= .1 ? STEP : .12;
    const each = b => { if (b.ghost || b.own === c || !dyn && b.prop) return; const px = c.p.x - b.x, pz = c.p.z - b.z; if (c.p.y > b.y1 || c.p.y + c.h < b.y0) return; let dx, dz, d, top = b.y1, q0, q1, lx, lz;
      if (b.k === 2) { const l = hypot(px, pz); if (l >= b.rad + r) return; if (l < 1e-4) { dx = 1; dz = 0; } else { dx = px / l; dz = pz / l; } d = l - b.rad; }
      else { lx = px * b.c - pz * b.s; lz = px * b.s + pz * b.c; if (Math.abs(lx) > b.hx + r || Math.abs(lz) > b.hz + r) return; q0 = clamp(lx, -b.hx, b.hx); q1 = clamp(lz, -b.hz, b.hz); dx = lx - q0; dz = lz - q1; d = hypot(dx, dz); if (d >= r) return; if (b.k === 1) { top = topOf(b, q0, q1); if (c.p.y > top) return; }
        if (d < 1e-4) { const e = [lx + b.hx, b.hx - lx, lz + b.hz, b.hz - lz], i = e.indexOf(Math.min(...e)); dx = i === 0 ? -1 : i === 1 ? 1 : 0; dz = i === 2 ? -1 : i === 3 ? 1 : 0; d = -e[i]; } else { dx /= d; dz /= d; } const wx = dx * b.c + dz * b.s; dz = -dx * b.s + dz * b.c; dx = wx; }
      if (c.p.y >= top - step && c.v.y <= .5) { if (d < r * .8) { c.p.y = top; if (c.v.y < 0) { c.vyHit = c.v.y; c.v.y = 0; } c.ground = true; c.on = b; } return; }
      if (c.p.y + c.h - b.y0 < .5 && c.v.y > 0) { c.p.y = b.y0 - c.h; c.v.y = 0; return; }
      c.p.x += dx * (r - d); c.p.z += dz * (r - d); const vn = c.v.x * dx + c.v.z * dz; if (vn < 0) { c.v.x -= dx * vn; c.v.z -= dz * vn; if (b.touch) b.touch(c, -vn); }
      if (!b.prop && !b.low) { const had = c.wall; c.wall = (had || new V3()).set(dx, 0, dz); c.wallTop = had ? Math.max(c.wallTop, b.y1) : b.y1; c.wallBot = b.y0; } };
    for (const b of list) each(b); for (const i of tr) each(treeSolid(i));
    const g = heightAt(c.p.x, c.p.z); if (c.p.y <= g) { normalAt(c.p.x, c.p.z, _n); if (_n.y < .68 && g - c.p.y > .02) { const k = (.68 - _n.y) * 14 * s; c.p.x += _n.x * k; c.p.z += _n.z * k; } c.p.y = heightAt(c.p.x, c.p.z); if (c.v.y < 0) { c.vyHit = c.v.y; c.v.y = 0; } c.ground = true; }
    if (was && !c.ground && c.v.y <= 0) { const q = groundAt(c.p.x, c.p.z, c.p.y, .1); if (c.p.y - q < .42) { c.p.y = q; c.ground = true; } }
  }
  const e = Math.max(Math.abs(c.p.x), Math.abs(c.p.z)); if (e > EDGE) { c.edge = 1; c.p.x = clamp(c.p.x, -EDGE - 25, EDGE + 25); c.p.z = clamp(c.p.z, -EDGE - 25, EDGE + 25); const k = (e - EDGE) / 25; c.p.x -= Math.sign(c.p.x) * (Math.abs(c.p.x) > EDGE ? k * 9 * dt : 0); c.p.z -= Math.sign(c.p.z) * (Math.abs(c.p.z) > EDGE ? k * 9 * dt : 0); const h = heightAt(c.p.x, c.p.z); if (c.p.y < h) c.p.y = h; } else c.edge = 0;
}

// ---------- rigid bodies ----------
export const phys = new CANNON.World({ gravity: new CANNON.Vec3(0, -18, 0) }); phys.broadphase = new CANNON.SAPBroadphase(phys); phys.allowSleep = true; phys.solver.iterations = 9; phys.defaultContactMaterial.friction = .45; phys.defaultContactMaterial.restitution = .12;
export const G = { STATIC: 1, PROP: 2, RAG: 4, PLAYER: 8, CAR: 16 };
const earth = new CANNON.Body({ mass: 0, shape: new CANNON.Plane(), collisionFilterGroup: G.STATIC, collisionFilterMask: -1 }); earth.quaternion.setFromEuler(-Math.PI / 2, 0, 0); earth.position.y = -1e4; phys.addBody(earth); export const earthBody = earth;
{ // the one plane in the world stands for the ground: contacts are worked out from the height of the land instead
  const N = phys.narrowphase, n = new V3(), w = new CANNON.Vec3();
  N.spherePlane = function (si, sj, xi, xj, qi, qj, bi, bj, ri, rj, just) { const h = heightAt(xi.x, xi.z); if (xi.y - si.radius > h + .02) return; normalAt(xi.x, xi.z, n); const p = (xi.y - h) * n.y; if (p > si.radius) return; if (just) return true;
    const r = this.createContactEquation(bi, bj, si, sj, ri, rj); r.ni.set(-n.x, -n.y, -n.z); r.ri.set(-n.x * si.radius + xi.x - bi.position.x, -n.y * si.radius + xi.y - bi.position.y, -n.z * si.radius + xi.z - bi.position.z); r.rj.set(xi.x - n.x * p - bj.position.x, xi.y - n.y * p - bj.position.y, xi.z - n.z * p - bj.position.z); this.result.push(r); this.createFrictionEquationsFromContact(r, this.frictionResult); };
  const conv = function (sp, sc, xp, xc, qp, qc, bp, bc, ri, rj, just) { const V = sc.vertices; let k = 0; if (xc.y - sc.boundingSphereRadius > heightAt(xc.x, xc.z) + sc.boundingSphereRadius) return; for (let i = 0; i < V.length; i++) { qc.vmult(V[i], w); const x = w.x + xc.x, y = w.y + xc.y, z = w.z + xc.z, h = heightAt(x, z); if (y > h) continue; if (just) return true; normalAt(x, z, n); const p = (y - h) * n.y;
      const r = this.createContactEquation(bp, bc, sp, sc, ri, rj); r.ni.set(n.x, n.y, n.z); r.ri.set(x - n.x * p - bp.position.x, y - n.y * p - bp.position.y, z - n.z * p - bp.position.z); r.rj.set(x - bc.position.x, y - bc.position.y, z - bc.position.z); this.result.push(r); k++; if (!this.enableFrictionReduction) this.createFrictionEquationsFromContact(r, this.frictionResult); } if (this.enableFrictionReduction && k) this.createFrictionFromAverage(k); };
  N.planeConvex = conv; N.planeBox = function (sp, sb, xp, xb, qp, qb, bp, bb, ri, rj, just) { sb.convexPolyhedronRepresentation.material = sb.material; sb.convexPolyhedronRepresentation.collisionResponse = sb.collisionResponse; if (!sb.convexPolyhedronRepresentation.boundingSphereRadius) sb.convexPolyhedronRepresentation.updateBoundingSphereRadius(); return conv.call(this, sp, sb.convexPolyhedronRepresentation, xp, xb, qp, qb, bp, bb, ri, rj, just); };
}
const live = new Set(), LIVE = [], qv = new CANNON.Quaternion(), qr = new CANNON.Quaternion(), YUP = new CANNON.Vec3(0, 1, 0); let beat = 0;
function bodyOf(o) { const b = new CANNON.Body({ mass: 0, collisionFilterGroup: G.STATIC, collisionFilterMask: G.PROP | G.RAG | G.CAR }), h = (o.y1 - o.y0) / 2; b.position.set(o.x, o.y0 + h, o.z); b.quaternion.setFromAxisAngle(YUP, o.r || 0);
  if (o.k === 1) for (let i = 1; i < o.prof.length; i++) { const [u0, a] = o.prof[i - 1], [u1, c] = o.prof[i], w = (o.ax ? o.hz : o.hx) * (u1 - u0), l = hypot(w, c - a), an = Math.atan2(c - a, w), m = (o.ax ? o.hz : o.hx) * (u0 + u1) / 2, y = (a + c) / 2 - o.y0 - h - .15; if (l < .05) continue; const q = new CANNON.Quaternion(); if (o.ax) q.setFromEuler(-an, 0, 0); else q.setFromEuler(0, 0, an); b.addShape(new CANNON.Box(o.ax ? new CANNON.Vec3(o.hx, .15, l / 2) : new CANNON.Vec3(l / 2, .15, o.hz)), o.ax ? new CANNON.Vec3(0, y, m) : new CANNON.Vec3(m, y, 0), q); }
  else b.addShape(new CANNON.Box(new CANNON.Vec3(o.k === 2 ? o.rad * .88 : o.hx, h, o.k === 2 ? o.rad * .88 : o.hz))); b.aabbNeedsUpdate = true; b.solid = o; return b; }
const trunks = new Map();
/** only the solids next to something that moves are handed to the physics engine */
export function streamBodies() { beat++; const seen = new Set();
  for (const b of phys.bodies) { if (b.type !== CANNON.Body.DYNAMIC || b.sleepState === 2) continue; const k = (b.position.x >> 2) * 4096 + (b.position.z >> 2); if (seen.has(k)) continue; seen.add(k); const x = (b.position.x >> 2) * 4, z = (b.position.z >> 2) * 4, m = 2.5;
    for (const o of solids.near(x - m, z - m, x + 4 + m, z + 4 + m, LIVE)) { if (o.ghost || o.prop) continue; o.beat = beat; if (!o.body) { o.body = bodyOf(o); phys.addBody(o.body); live.add(o); } }
    trees(x - m, z - m, x + 4 + m, z + 4 + m, i => { const T = land.T; if (T.k[i] === 6 || T.burn[i] > 250) return; let o = trunks.get(i); if (!o) { o = { ...treeSolid(i) }; o.body = bodyOf(o); phys.addBody(o.body); trunks.set(i, o); live.add(o); } o.beat = beat; }); }
  if (beat % 30 === 0) for (const o of live) if (beat - o.beat > 120) { phys.removeBody(o.body); o.body = null; live.delete(o); if (o.k === 2 && o.tree !== undefined) trunks.delete(o.tree); } }
export const spot = (x, z, up = 0) => new V3(x, heightAt(x, z) + up, z);
export const randomNear = (p, a, b) => { const t = rand(6.283), r = rand(a, b); return new V3(p.x + Math.cos(t) * r, 0, p.z + Math.sin(t) * r); };
