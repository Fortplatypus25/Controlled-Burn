// node simplify.mjs names…: work/<name>.raw -> work/<name>.sim: fewer triangles where the surface is flat, in four levels of detail (3 close … 0 far away)
import fs from 'node:fs'; import { MeshoptSimplifier as S } from 'meshoptimizer'; await S.ready; const W = new URL('./work/', import.meta.url).pathname;
const wheel = n => n.startsWith('w_');
/** level: [source level, greatest error in metres, weight of the shading, share of triangles kept at least] */
const LV = { 3: [2, .0011, .0035, .10], 2: [1, .005, .003, .12], 1: [0, .012, .002, .25], 0: [0, .06, .0008, .04] }, LW = { 3: [2, .0012, .012, .12], 2: [1, .004, .010, .15], 1: [0, .010, .006, .2], 0: [0, .05, .002, .08] };
for (const n of process.argv.slice(2)) {
  const b = fs.readFileSync(W + n + '.raw'), h = b.readUInt32LE(0), H = JSON.parse(b.subarray(4, 4 + h)), base = 4 + h, out = [], bin = []; let at = 0; const line = [];
  for (const l of [3, 2, 1, 0]) for (const g of ['main', 'glass']) {
    const [src, err, wn, keep] = (wheel(n) ? LW : LV)[l], m = H.find(q => q.k === g + src); if (!m) continue; const o = base + m.at, ab = b.buffer.slice(b.byteOffset + o, b.byteOffset + o + m.nv * 32 + m.ni * 4 + m.nv * 4), F = new Float32Array(ab, 0, m.nv * 8), I = new Uint32Array(ab, m.nv * 32, m.ni), A = new Uint8Array(ab, m.nv * 32 + m.ni * 4, m.nv * 4);
    const P = new Float32Array(m.nv * 3), Q = new Float32Array(m.nv * 5); for (let i = 0; i < m.nv; i++) { for (let k = 0; k < 3; k++) { P[i * 3 + k] = F[i * 8 + k]; Q[i * 5 + k] = F[i * 8 + 3 + k]; } Q[i * 5 + 3] = F[i * 8 + 6]; Q[i * 5 + 4] = F[i * 8 + 7]; }
    const flags = ['ErrorAbsolute']; if (l < 3) flags.push('Prune'); if (l < 1) flags.push('Permissive'); const lock = null; let [J] = S.simplifyWithAttributes(I, P, 3, Q, 5, [wn, wn, wn, wn * 2, wn * 2], lock, Math.floor(m.ni * keep / 3) * 3, err, flags);
    const map = new Int32Array(m.nv).fill(-1); let nv = 0; const V = []; const K = new Uint32Array(J.length); for (let i = 0; i < J.length; i++) { if (map[J[i]] < 0) { map[J[i]] = nv++; V.push(J[i]); } K[i] = map[J[i]]; }
    const f = new Float32Array(nv * 8), a = new Uint8Array(nv * 4); V.forEach((v, i) => { f.set(F.subarray(v * 8, v * 8 + 8), i * 8); a.set(A.subarray(v * 4, v * 4 + 4), i * 4); }); out.push({ k: g + l, nv, ni: K.length, at }); for (const q of [f, K, a]) { bin.push(Buffer.from(q.buffer, q.byteOffset, q.byteLength)); at += q.byteLength; } line.push(`${g[0]}${l} ${m.ni / 3}>${K.length / 3}`);
  }
  let j = Buffer.from(JSON.stringify(out)); j = Buffer.concat([j, Buffer.alloc((4 - (j.length + 4) % 4) % 4, 32)]); const s = Buffer.alloc(4); s.writeUInt32LE(j.length); fs.writeFileSync(W + n + '.sim', Buffer.concat([s, j, ...bin])); console.log(n, line.join(' '));
}
