// Packs the people made by build.py for the game: four levels of detail, small numbers, one compressed file each.
//   node tools/people/pack.mjs [names...]
import fs from 'node:fs'; import zlib from 'node:zlib'; import { MeshoptSimplifier as S } from 'meshoptimizer';
const R = new URL('./work/', import.meta.url).pathname, OUT = new URL('../../game/assets/people/', import.meta.url).pathname; await S.ready;
const names = process.argv.length > 2 ? process.argv.slice(2) : fs.readdirSync(R).filter(f => f.endsWith('.raw')).map(f => f.slice(0, -4)); let total = 0;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), i8 = x => clamp(Math.round(x * 127), -127, 127), u8 = x => clamp(Math.round(x * 255), 0, 255), i16 = x => clamp(Math.round(x * 32767), -32767, 32767), u16 = x => clamp(Math.round(x * 65535), 0, 65535);
/** metres of surface per width of the picture, the same number for every point of one island: 0..31, quarter octaves from 1/16 m */
function density(nv, F, P, U) {
  const up = new Int32Array(nv).map((_, i) => i), find = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }; for (let i = 0; i < F.length; i += 3) { const a = find(F[i]); up[find(F[i + 1])] = a; up[find(F[i + 2])] = find(a); }
  const A = new Float64Array(nv), B = new Float64Array(nv); for (let i = 0; i < F.length; i += 3) { const [a, b, c] = [F[i], F[i + 1], F[i + 2]], e = [0, 1, 2].map(k => P[b * 3 + k] - P[a * 3 + k]), f = [0, 1, 2].map(k => P[c * 3 + k] - P[a * 3 + k]), r = find(a); A[r] += Math.hypot(e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]); B[r] += Math.abs((U[b * 2] - U[a * 2]) * (U[c * 2 + 1] - U[a * 2 + 1]) - (U[c * 2] - U[a * 2]) * (U[b * 2 + 1] - U[a * 2 + 1])); }
  return Uint8Array.from({ length: nv }, (_, i) => { const r = find(i); return clamp(Math.round((Math.log2(Math.sqrt(A[r] / Math.max(B[r], 1e-12))) + 4) * 4), 0, 31); }); }
for (const nm of names) {
  const b = fs.readFileSync(R + nm + '.raw'), L = b.readUInt32LE(0), h = JSON.parse(b.subarray(4, 4 + L).toString()); let o = 4 + L; const f = (n, T = Float32Array) => { const a = new T(b.buffer.slice(b.byteOffset + o, b.byteOffset + o + n * 4)); o += n * 4; return a; };
  const { nv, nt, nh, nc } = h, P = f(nv * 3), N = f(nv * 3), U = f(nv * 2), X = f(nv * 4), W = f(nv * 4), M = f(nv * 9), B = f(nv * 4, Uint32Array), F = f(nt * 3, Uint32Array);
  // --- body: every piece is reduced on its own, faces and hands least
  const at = new Float32Array(nv * 7); for (let i = 0; i < nv; i++) { at.set([N[i * 3], N[i * 3 + 1], N[i * 3 + 2], U[i * 2], U[i * 2 + 1], X[i * 4 + 1] === 5 && P[i * 3 + 1] > h.eye[1] - .13 ? 1 : 0, 0], i * 7); }
  const red = (I, want, err, wn = .35, wu = 1.2, fl = []) => I.length / 3 <= want ? I : S.simplifyWithAttributes(I, P, 3, at, 7, [wn, wn, wn, wu, wu, 0, 0], null, Math.floor(want) * 3, err, ['ErrorAbsolute', ...fl])[0];
  { let q = 0; for (const [n, c] of h.parts) { const k = n === 'eyes' ? 13 : n === 'teeth' ? 14 : n.startsWith('eyelashes') ? 15 : 0; if (k) for (let i = q * 3; i < (q + c) * 3; i++) X[F[i] * 4 + 2] = k; q += c; } }
  const den = density(nv, F, P, U);
  const lods = [[], [], [], []]; let q = 0;
  for (const [n, c] of h.parts) {
    const I = F.slice(q * 3, (q + c) * 3); q += c; const ot = n.startsWith('outfit'), k = n === 'body' ? .185 : ot ? Math.min(1, 5200 / c) : n.startsWith('shoes') ? .42 : n === 'teeth' ? .07 : n === 'eyelashes_eyelashes01' ? .7 : 1, a = red(I, c * k, n === 'teeth' ? .004 : n === 'body' ? .0006 : .0016); lods[0].push(a);
    if (n !== 'teeth' && !n.startsWith('eyelashes')) { const w = n === 'body' ? 1300 : ot ? Math.min(c * .24, 1500) : n.startsWith('shoes') ? 260 : c * .4, d = red(a, w, .006, .2, .7, ['Permissive']); lods[1].push(d); if (n !== 'eyes') { const s = w * .24, e = red(d, s, .02, .08, .25, ['Permissive']); lods[2].push(e); const g = red(e, s * .3, .05, .02, .08, ['Permissive', 'Prune']); lods[3].push(g); } else lods[2].push(red(d, 24, .01)); }
  }
  const flat = lods.map(l => { const n = l.reduce((a, x) => a + x.length, 0), r = new Uint32Array(n); let k = 0; for (const x of l) { r.set(x, k); k += x.length; } return r; });
  // renumber the points in the order they are used, coarse levels first, so a far person touches few of them
  const map = new Int32Array(nv).fill(-1); let cnt = 0; const lvN = []; for (const l of [3, 2, 1, 0]) { for (const i of flat[l]) if (map[i] < 0) map[i] = cnt++; lvN[l] = cnt; }
  const inv = new Uint32Array(cnt); for (let i = 0; i < nv; i++) if (map[i] >= 0) inv[map[i]] = i; let mm = 1e-6; for (const x of M) mm = Math.max(mm, Math.abs(x)); let hm = 1e-6;
  const V = { p: new Int16Array(cnt * 4), n: new Int8Array(cnt * 4), u: new Uint16Array(cnt * 2), b: new Uint8Array(cnt * 4), w: new Uint8Array(cnt * 4), m: new Int8Array(cnt * 12) };
  for (let j = 0; j < cnt; j++) { const i = inv[j]; V.p.set([i16(P[i * 3] / 1.3), i16((P[i * 3 + 1] - 1) / 1.3), i16(P[i * 3 + 2] / 1.3), 0], j * 4); V.n.set([i8(N[i * 3]), i8(N[i * 3 + 1]), i8(N[i * 3 + 2]), i8(X[i * 4])], j * 4); V.u.set([u16(U[i * 2]), u16(U[i * 2 + 1])], j * 2);
    const w = [0, 1, 2, 3].map(k => u8(W[i * 4 + k])); w[0] += 255 - w[0] - w[1] - w[2] - w[3]; V.b.set(B.subarray(i * 4, i * 4 + 4), j * 4); V.w.set(w, j * 4); for (let k = 0; k < 3; k++) V.m.set([i8(M[i * 9 + k * 3] / mm), i8(M[i * 9 + k * 3 + 1] / mm), i8(M[i * 9 + k * 3 + 2] / mm), [i8(X[i * 4 + 3]), den[i] | (X[i * 4 + 2] >> 4) << 5, X[i * 4 + 1] | (X[i * 4 + 2] & 15) << 3][k]], j * 12 + k * 4); }
  const ix = flat.map(l => Uint16Array.from(l, i => map[i])), chunks = [V.p, V.n, V.u, V.b, V.w, V.m, ...ix], out = { name: nm, bones: h.bones, par: h.par, joints: h.joints, chains: h.chains, nv: cnt, lod: ix.map(l => l.length), lv: lvN, mm, eye: h.eye, top: h.top, height: h.height, tints: h.tints, pair: h.pair, male: h.male, kinds: h.kinds, radii: h.radii, hats: h.parts.some(p => p[0].startsWith('own_')) ? 1 : 0, glasses: h.parts.some(p => p[0] === 'extra_glasses') ? 1 : 0 };
  // --- hair: one entry per node of a strand card; the two edges are made when loading
  if (nh) {
    const P = f(nh * 3), D = f(nh * 3), N = f(nh * 3), T = f(nh * 3), U = f(nh * 2), X = f(nh * 4), W = f(nh * 4), M = f(nh * 9), B = f(nh * 4, Uint32Array), n = nh / 2; for (const x of M) hm = Math.max(hm, Math.abs(x));
    const H = { p: new Int16Array(n * 4), s: new Int8Array(n * 4), n: new Int8Array(n * 4), t: new Int8Array(n * 4), b: new Uint8Array(n * 4), w: new Uint8Array(n * 4), m: new Int8Array(n * 12), c: Uint8Array.from(h.cards, c => c / 2 + 1) };
    for (let j = 0; j < n; j++) { const i = j * 2, u = Math.min(U[i * 2], U[i * 2 + 2]), fl = U[i * 2] > U[i * 2 + 2] ? 1 : 0, D3 = [0, 1, 2].map(k => -D[i * 3 + k]); H.p.set([i16(P[i * 3] / 1.3), i16((P[i * 3 + 1] - 1) / 1.3), i16(P[i * 3 + 2] / 1.3), i16(U[i * 2 + 1])], j * 4); H.s.set([...D3.map(x => i8(x / .025)), Math.floor(u * 8) | fl << 3 | (X[i * 4 + 2] & 7) << 4], j * 4); H.n.set([i8(N[i * 3]), i8(N[i * 3 + 1]), i8(N[i * 3 + 2]), i8(X[i * 4])], j * 4); H.t.set([i8(T[i * 3]), i8(T[i * 3 + 1]), i8(T[i * 3 + 2]), i8(X[i * 4 + 1] + (X[i * 4 + 3] > 0 ? 0 : 0))], j * 4);
      const w = [0, 1, 2, 3].map(k => u8(W[i * 4 + k])); w[0] += 255 - w[0] - w[1] - w[2] - w[3]; H.b.set(B.subarray(i * 4, i * 4 + 4), j * 4); H.w.set(w, j * 4); for (let k = 0; k < 9; k++) H.m[j * 12 + (k / 3 | 0) * 4 + k % 3] = i8(M[i * 9 + k] / hm); }
    out.hair = { n, cards: h.cards.length, hm }; chunks.push(H.p, H.s, H.n, H.t, H.b, H.w, H.m, H.c);
  }
  // neighbours differ little: store byte planes of differences, that packs well
  const pad = a => { const by = Buffer.from(a.buffer, a.byteOffset, a.byteLength), e = (4 - by.length % 4) % 4; return e ? Buffer.concat([by, Buffer.alloc(e)]) : by; };
  const delta = (a, w) => { const r = new a.constructor(a.length); for (let i = 0; i < a.length; i++) r[i] = i < w ? a[i] : a[i] - a[i - w]; return r; }, wd = [4, 4, 2, 0, 0, 0, ...ix.map(() => 1), 4, 4, 4, 4, 0, 0, 0, 0];
  const body = Buffer.concat(chunks.map((a, i) => pad(wd[i] ? delta(a, wd[i]) : a))), z = zlib.deflateSync(body, { level: 9 }); out.bytes = body.length; let j = Buffer.from(JSON.stringify(out)); j = Buffer.concat([j, Buffer.alloc((4 - j.length % 4) % 4, 32)]); const hd = Buffer.alloc(4); hd.writeUInt32LE(j.length); fs.writeFileSync(OUT + nm + '.bin', Buffer.concat([hd, j, z])); total += z.length;
  console.log(nm.padEnd(11), 'points', cnt, 'levels', ix.map(l => l.length / 3).join('/'), 'hair nodes', out.hair?.n || 0, 'cards', out.hair?.cards || 0, (z.length / 1024 | 0) + ' KB');
}
console.log('all', (total / 1048576).toFixed(1), 'MB');
