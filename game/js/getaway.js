// A car driven by somebody in a great hurry: the same physics as the player's truck, along the roads, away from him. It can be chased, rammed, set alight and run off the road.
import { hypot } from './num.js';
import { V3, clamp, rand, angDiff, damp } from './core.js'; import { nodes, nearRoad, roadPoint } from './roads.js'; import { surfaceAt, GRIP, GRAV } from './drive.js'; import { rouse } from './autos.js'; import { cars } from './cars.js'; import { sfx } from './audio.js';
const { sin, cos, atan2, min, max, abs, PI, sqrt } = Math, STEP = 4, R = { x: 0, z: 0 }, ok = r => /hwy|main|street|back|county/.test(r.c);
/** c drives off; p: who it runs from */
export function flight(c, p) {
  const q = nearRoad(c.p.x, c.p.z, 60, ok); if (!q) return null; rouse(c); c.D.driven = true; c.D.still = 0; sfx.starter?.(c); const F = { c, P: [], i: 0, r: q.r, s: q.s, dir: 1, p, slow: 0, back: 0, wait: .9, lane: rand(.6, 1.7), t: 0, stuck: 0, v: 0 }; let best = -1e9;
  for (const d of [1, -1]) { const o = roadPoint(q.r, q.s + d * 45, 0, R), away = hypot(o.x - p.x, o.z - p.z), room = d > 0 ? q.r.len - q.s : q.s, turn = abs(angDiff(c.yaw, atan2(o.x - c.p.x, o.z - c.p.z))), k = away - turn * 9 - (room < 30 ? 15 : 0); if (k > best) { best = k; F.dir = d; } } extend(F); return F;
}
function extend(F) { // the way ahead is made of points every 4 m; at a crossing he takes what leads away
  while (F.P.length - F.i < 45) {
    const r = F.r, e = r.nodes.find(n => F.dir > 0 ? n.s > F.s + .1 && n.s <= F.s + STEP : n.s < F.s - .1 && n.s >= F.s - STEP) || null; let s = F.s + F.dir * STEP, turn = false; if (s > r.len || s < 0) { s = clamp(s, 0, r.len); turn = true; }
    if (e && (turn || e.n.e.length > 2)) { const n = e.n, h = atan2(roadPoint(r, e.s, 0, R).dx * F.dir, R.dz * F.dir); let b = null, bk = -1e9; for (const l of n.e) { if (!ok(l.r)) continue; const d = l.s1 > l.s0 ? 1 : -1, o = roadPoint(l.r, l.s0 + d * min(40, l.len), 0, R), a = atan2(o.x - n.x, o.z - n.z), bend = abs(angDiff(h, a)); if (bend > 2.5 && n.e.length > 1) continue; const k = hypot(o.x - F.p.x, o.z - F.p.z) * .5 - bend * 16 + (l.r.c === 'hwy' || l.r.c === 'county' ? 14 : 0) + (l.to.e.length < 2 ? -60 : 0) + Math.random() * 14; if (k > bk) { bk = k; b = { l, d }; } }
      if (b) { F.r = b.l.r; F.s = b.l.s0; F.dir = b.d; F.P.push([n.x, n.z]); continue; } if (turn) { F.dir *= -1; continue; } }
    F.s = s; if (turn) { F.dir *= -1; } const o = roadPoint(r, s, 0, R); F.P.push([o.x, o.z]);
  }
}
/** every frame: steering, gas and brake. Returns false once he is stuck for good */
export function hurry(F, dt) {
  const c = F.c, D = c.D; if (!D || c.dead || c.gone) return false; F.t += dt; if (F.wait > 0) { F.wait -= dt; D.gas = 0; D.brake = 1; return true; } D.brake = 0; D.driven = true; const P = F.P, v = F.v = hypot(c.v.x, c.v.z), x = c.p.x + sin(c.yaw) * 1.4, z = c.p.z + cos(c.yaw) * 1.4;
  let bi = F.i, bd = 1e9; for (let i = F.i; i < min(P.length, F.i + 14); i++) { const d = hypot(P[i][0] - x, P[i][1] - z); if (d < bd - .01) { bd = d; bi = i; } } F.i = bi; if (F.i > 60) { P.splice(0, 40); F.i -= 40; } extend(F);
  const grip = GRIP[surfaceAt(c.p.x, c.p.z)] * GRAV; let want = clamp(27 - max(0, hypot(F.p.x - c.p.x, F.p.z - c.p.z) - 45) * .09, 16, 27); for (let j = F.i + 1; j < F.i + 26 && j + 2 < P.length; j++) { const a = atan2(P[j][0] - P[j - 1][0], P[j][1] - P[j - 1][1]), b = atan2(P[j + 2][0] - P[j][0], P[j + 2][1] - P[j][1]), k = abs(angDiff(a, b)) / (STEP * 1.5); if (k > .004) { const vc = sqrt(grip * .82 / k), dist = (j - F.i - 1) * STEP; want = min(want, sqrt(vc * vc + 2 * grip * .55 * dist)); } } want = max(5, want);
  // keeps right, and goes round whoever is in the way
  let lane = F.lane; for (const o of cars) { if (o === c || o.gone) continue; const X = o.p.x - c.p.x, Z = o.p.z - c.p.z, f = X * sin(c.yaw) + Z * cos(c.yaw), l = X * cos(c.yaw) - Z * sin(c.yaw); if (f > 1 && f < 9 + v * 1.5 && abs(l) < c.hw + o.hw + .9) { const ov = o.v.x * sin(c.yaw) + o.v.z * cos(c.yaw); if (ov < v) { lane = l > 0 ? F.lane + 2.6 : F.lane - 3.4; if (f < 6 + (v - ov) * .55) want = min(want, max(3, ov + 2)); } } } F.now = damp(F.now ?? 0, lane, 2.2, dt);
  const L = 6.5 + v * .52, j = min(P.length - 2, F.i + max(1, Math.round(L / STEP))), dx = P[j + 1][0] - P[j][0], dz = P[j + 1][1] - P[j][1], l = hypot(dx, dz) || 1, tx = P[j][0] - dz / l * F.now, tz = P[j][1] + dx / l * F.now, err = angDiff(c.yaw, atan2(tx - c.p.x, tz - c.p.z));
  if (F.back > 0) { F.back -= dt; D.gas = -.85; D.steer = -clamp(err * 1.8, -1, 1); D.hand = 0; if (F.back <= 0) F.slow = 0; return F.stuck < 5; }
  D.steer = damp(D.steer, clamp(err * (v > 16 ? 1.5 : 2.1), -1, 1), 9, dt); D.hand = abs(err) > 1.1 && v > 9 ? 1 : 0; const turn = abs(err) > 1.9 && v < 4; D.gas = v < want - .5 ? (abs(err) > .9 && v > 7 ? .35 : 1) : v > want + 1.5 ? -.9 : .15;
  if (v < 1.2) F.slow += dt; else F.slow = max(0, F.slow - dt * 2); if (F.slow > 1.3 || turn && F.slow > .5) { F.back = rand(1, 1.7); F.stuck++; } else if (v > 9) F.stuck = max(0, F.stuck - dt * .4); return true;
}
