// The Sorchville Fire Department. When a fire takes hold of several buildings the horn on the fire house howls, the door rolls up and the engine drives over the roads to it.
// Four people get out: one works the pump, one gives orders, two walk their hoses up to the flames. When nothing burns any more they pack up and drive home.
import { hypot } from './num.js';
import { V3, clamp, damp, rand, angDiff, time, camera } from './core.js';
import { stand, parked, rouse } from './autos.js'; import { enter, way, sit, getOut, traffic, loose, remove, vanish, turnAbout } from './traffic.js'; import { nearRoad, roadPoint } from './roads.js';
import { burning, nearest, quench, wild } from './wildfire.js'; import { heightAt, groundAt, raycast, solids, waterAt } from './land.js'; import { world } from './place.js'; import { kit } from './kit.js'; import { day } from './day.js'; import { glow } from './lamps.js';
import { game } from './state.js'; import { sfx, sound } from './audio.js'; import { tell } from './talk.js'; import { radio } from './radio.js'; import { where } from './zones.js'; import { Hose, Water } from './hose.js'; import { PO } from './person.js'; import { adopt } from './folk.js'; import { fx } from './fx.js';
const { sin, cos, abs, max, min, atan2, PI } = Math, D2 = PI / 180, a = new V3(), b = new V3(), d = new V3(), near = [];
/** st: idle, call, roll, drive, work, pack, home, in, lost */
export const dept = { st: 'idle', t: 0, c: null, h: null, door: null, site: new V3(), crew: [], calls: 0, hot: 0, x: 0, z: 0, yaw: 0 };
const LX = -.6, LZ = 1.75, SEED = [.18, .43, .67, .91]; // the bay's middle, how deep it stands
const on = (lx, lz) => { const i = dept.h.it, s = sin(i.rot * D2), k = cos(i.rot * D2); return [i.x + lx * k + lz * s, i.z + lz * k - lx * s]; };
/** the engine stands in its bay, nose to the street */
export function parkEngine() {
  const h = dept.h ||= kit.builds.find(q => q.b.k === 'firehouse'); if (!h) return; dept.door ||= world.rolls.find(r => r.h === h); clearCrew(); if (dept.c && !dept.c.gone) { const i = parked.indexOf(dept.c); if (i >= 0) parked.splice(i, 1); remove(dept.c); }
  const [x, z] = on(LX, LZ); dept.x = x; dept.z = z; dept.yaw = h.it.rot * D2; const c = dept.c = stand('firetruck', x, z, dept.yaw, { seed: .431, dust: .05, wear: .16 }); c.keep = 1; c.keepCrew = true; c.pilot = 'fireman'; parked.push(c); if (dept.door) dept.door.to = 0; dept.st = 'idle'; dept.t = 0; dept.hot = 0;
}
function clearCrew() { for (const e of dept.crew) { drop(e); if (!e.disposed && !e.folk) vanish(e); } dept.crew.length = 0; }
const drop = e => { e.line?.dispose(); e.line = null; e.water?.dispose(); e.water = null; };
export function clearDept() { if (dept.c) parkEngine(); }
/** the call goes out. p: where it burns */
export function callOut(p) {
  if (dept.st !== 'idle' || !dept.c || dept.c.dead || dept.h.gone || dept.h.fire) return false; dept.site.copy(p); dept.st = 'call'; dept.t = 0; dept.calls++; dept.n = 0; const i = dept.h.it; a.set(i.x, i.by + 12.6, i.z); sfx.siren(a); radio('Dispatch', `Tallow County Fire, structure fire at ${where(p.x, p.z)}. More than one building. Engine One, respond.`, { tones: 1 }); radio('Engine One', "Engine One, we're rolling.", { wait: 22 }); return true;
}
/** the middle of the burning houses that belong together, or null */
function blaze() { const L = [...burning].filter(h => h.fire && h.fire.k > .25 && !h.it.name.startsWith('canopy')); if (!L.length) return null; let best = null; for (const h of L) { const G = L.filter(q => hypot(q.x - h.x, q.z - h.z) < 150); if (!best || G.length > best.length) best = G; } const m = new V3(); for (const h of best) m.x += h.x / best.length, m.z += h.z / best.length; m.y = heightAt(m.x, m.z); m.n = best.length; return m; }
/** a place on a road from where the hoses reach */
function reachable(p) {
  let best = null, bs = 1e9; const seen = new Set(); for (const [R, n] of [[0, 1], [18, 6], [38, 10], [62, 12]]) for (let i = 0; i < n; i++) { const an = i / n * 6.283 + .3; const q = nearRoad(p.x + sin(an) * R, p.z + cos(an) * R, R ? 26 : 120); if (!q) continue; const k = q.r.i + ':' + (q.s / 9 | 0); if (seen.has(k)) continue; seen.add(k); const x = q.x, z = q.z, f = nearest(b.set(x, q.y, z), 70), D = f ? f.d : hypot(x - p.x, z - p.z); const s = abs(D - 22) + (D < 13 ? 60 : 0) + (q.r.c === 'drive' ? 9 : 0) + hypot(x - p.x, z - p.z) * .25; if (s < bs) { bs = s; best = { r: q.r, s: clamp(q.s, 3, q.r.len - 3) }; } } return best;
}
/** drives there. home: back into the bay */
function go(to, o = {}) {
  const c = dept.c, zf = max(...c.wheels.map(w => w.z)), X = c.p.x + sin(c.yaw) * zf, Z = c.p.z + cos(c.yaw) * zf, inBay = hypot(c.p.x - dept.x, c.p.z - dept.z) < 3; const q = nearRoad(X, Z, 60, r => inBay ? r.c === 'street' : true); if (!q) return false; const from = { r: q.r, s: q.s }, legs = way(from, to, r => r.c === 'drive' ? 3 : r.c === 'lane' ? 1.6 : 1); if (!legs?.length) return false;
  const e = legs[0], k = e.s1 > e.s0 ? 1 : -1, tx = q.dx * k, tz = q.dz * k; let lead = null, s0 = q.s;
  if (inBay) { lead = pullOut(q, k); s0 = q.s + k * 27; } else if (sin(c.yaw) * tx + cos(c.yaw) * tz < -.2) { const u = turnRound(c, q, k, X, Z); if (!u) { if (!c.T || !traffic.has(c)) return false; turnAbout(c, atan2(tx, tz), () => go(to, o)); c.T.tag = 1; c.hold = 0; return true; } lead = u; s0 = q.s + k * 24; }
  if ((e.s1 - s0) * k < 12) { if (legs.length > 1) { legs.shift(); s0 = legs[0].s0; } else e.s1 = clamp(s0 + k * 12, 1, q.r.len - 1); } if (legs[0] === e) e.s0 = clamp(s0, 0, q.r.len); traffic.delete(c); loose.delete(c); const i = parked.indexOf(c); if (i >= 0) parked.splice(i, 1); if (c.D) Object.assign(c.D, { driven: false, brake: 0, gas: 0 });
  enter(c, legs[0].r, legs[0].s0, legs[0].s1 > legs[0].s0 ? 1 : -1, { legs, lead, tail: o.tail, k: 1, fast: o.fast || 1, v: 0 }); c.T.tag = 1; c.hold = 0; return true;
}
const S5 = x => x * x * (3 - 2 * x);
/** out of the bay, round onto the street: q the place on the street before the door, k the direction along it */
function pullOut(q, k) {
  const f = [sin(dept.yaw), cos(dept.yaw)], t = [q.dx * k, q.dz * k], right = f[0] * t[1] - f[1] * t[0] < 0, R = 6.6, P = [], D = (q.x - dept.x) * f[0] + (q.z - dept.z) * f[1]; // D: from the truck's place to the middle of the street
  const zf = max(...dept.c.wheels.map(w => w.z)), turnAt = right ? D - 3.4 : D + 1.9 - R; for (let s = zf + 1.2; s < turnAt; s += 1.6) P.push([dept.x + f[0] * s, dept.z + f[1] * s, f[0], f[1], 3.2]); for (let i = 0; i <= 8; i++) { const w = i / 8 * PI / 2, u = turnAt + sin(w) * R, v = (1 - cos(w)) * R; P.push([dept.x + f[0] * u + t[0] * v, dept.z + f[1] * u + t[1] * v, f[0] * cos(w) + t[0] * sin(w), f[1] * cos(w) + t[1] * sin(w), 4]); }
  if (right) { const u0 = turnAt + R, u1 = D - 1.9; for (let i = 1; i <= 8; i++) { const x = i / 8, u = u0 + (u1 - u0) * S5(x), v = R + 19 * x, m = (u1 - u0) * 6 * x * (1 - x) / 19, l = hypot(1, m); P.push([dept.x + f[0] * u + t[0] * v, dept.z + f[1] * u + t[1] * v, (t[0] + f[0] * m) / l, (t[1] + f[1] * m) / l, 7]); } } return P;
}
/** a wide turn over the verge, if there is room; or null */
function turnRound(c, q, k, X, Z) {
  const h = [sin(c.yaw), cos(c.yaw)]; for (const sd of [1, -1]) { const n = [h[1] * sd, -h[0] * sd], R = 7.2, P = []; let ok = true; const m = 14; for (let i = 0; i <= m; i++) { const w = i / m * PI, x = X + h[0] * (3 + sin(w) * R) + n[0] * (1 - cos(w)) * R, z = Z + h[1] * (3 + sin(w) * R) + n[1] * (1 - cos(w)) * R; P.push([x, z, h[0] * cos(w) + n[0] * sin(w), h[1] * cos(w) + n[1] * sin(w), 3]); const y = heightAt(x, z); if (waterAt(x, z) > y || abs(y - c.p.y) > 2.2) ok = false; for (const o of solids.near(x - 2, z - 2, x + 2, z + 2, near)) if (!o.ghost && o.car !== c && !o.low && o.y1 > y + .5 && o.y0 < y + 2.5) { const dx = x - o.x, dz = z - o.z; if (o.k === 2 ? hypot(dx, dz) < (o.rad || .2) + 1.85 : abs(dx * o.c - dz * o.s) < o.hx + 1.85 && abs(dx * o.s + dz * o.c) < o.hz + 1.85) ok = false; } if (!ok) break; } if (ok) return P; } return null;
}
const unseen = (x, y, z, r = 150) => { a.set(x, y + 1.5, z).sub(camera.position); const l = a.length(); if (l > r) return true; camera.getWorldDirection(b); return a.dot(b) < l * .2 && l > 25; };

// ---------- the people ----------
const ROLE = ['pump', 'chief', 'hose', 'hose'];
function unload(i) { const c = dept.c, e = c.crew[i]; if (!e) return; getOut(e, 'watch', { raw: 1 }); e.role = ROLE[i]; e.seat0 = i; e.keep = 60; e.brain = fireman; e.st = 'live'; e.ph2 = 0; e.wet = 0; e.nerve = 9; e.k.sp = 5; e.name = e.name || 'Fire fighter'; e.onHurt = (o, n) => { e.bad = (e.bad || 0) + n; if (e.bad > 16 && !e.folk) quit(e); }; e.onDeath = () => { drop(e); }; e.onGone = () => drop(e); dept.crew.push(e); }
/** attacked: he throws the hose down and runs */
function quit(e) { drop(e); e.tool?.drop(); e.tool = null; e.stance = null; e.aimAt = null; const i = dept.crew.indexOf(e); if (i >= 0) dept.crew.splice(i, 1); adopt(e, 'run'); }
function walk(e, x, z, w, sp, r, dt) { const dx = x - e.p.x, dz = z - e.p.z, l = hypot(dx, dz); if (l < r) return true; w.x = dx / l; w.z = dz / l; w.sp = sp * clamp(l / 1.1, .35, 1); e.steer(w, dt, .5); return false; }
/** walks to a place beside the engine, given in its own measures, and round it if he stands on the other side */
function beside(e, lx, lz, w, sp, r, dt) {
  const c = dept.c, B = c.m.box, q = c.local(e.p, b), ex = q.x, ez = q.z, H = c.hw + .75, s = lx > 0 ? 1 : -1; let tx = lx, tz = lz; if (ex * s < c.hw * .6) { const end = abs(ez - B[4]) < abs(ez - B[2]) ? B[4] + 1.1 : B[2] - 1.1, out = end > 0 ? ez > B[4] + .4 : ez < B[2] - .4; if (out || abs(ex) < c.hw && !(ez > B[2] && ez < B[4])) { tx = s * H; tz = end; } else { tx = (ex > 0 ? 1 : -1) * H; tz = end; } } c.world(tx, 0, tz, a); const x = a.x, z = a.z, done = walk(e, x, z, w, sp, tx === lx && tz === lz ? r : .5, dt); return done && tx === lx && tz === lz;
}
const face = (e, x, z, k, dt) => e.turn(atan2(x - e.p.x, z - e.p.z), k, dt);
/** a good place to stand: 9 m from the flames, on the side he comes from, with nothing in between */
function post(e, f) {
  const c = dept.c, an0 = atan2(e.p.x - f.x, e.p.z - f.z); let best = null, bs = 1e9; for (const D of [8.6, 11.5]) for (let i = 0; i < 11; i++) { const an = an0 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * .5, x = f.x + sin(an) * D, z = f.z + cos(an) * D, y = groundAt(x, z, max(heightAt(x, z), f.y - 2) + 1.4); if (waterAt(x, z) > y + .2 || hypot(x - c.p.x, z - c.p.z) > 64) continue; let s = abs(i) * .5 + hypot(x - e.p.x, z - e.p.z) * .12 + (D > 9 ? 1 : 0); const q = nearest(a.set(x, y, z), 5.2); if (q) s += (5.2 - q.d) * 3; for (const m of dept.crew) if (m !== e && m.goal && hypot(m.goal.x - x, m.goal.z - z) < 3) s += 5; if (solids.near(x - .5, z - .5, x + .5, z + .5, near).some(o => !o.ghost && !o.low && o.y1 > y + .6 && o.y0 < y + 1.6)) continue; b.set(f.x - x, f.y + .4 - y - 1.3, f.z - z); const l = b.length(), h = raycast(a.set(x, y + 1.3, z), b.divideScalar(l), l); if (h && h.t < l * .62) s += 7; if (s < bs) { bs = s; best = new V3(x, y, z); } } return best;
}
/** the water comes down here: puts fires out, cools people who burn, and the hero, if he gets in its way */
function soak(e, dt) {
  const p = e.water.hit; const n = quench(p, 3.3, dt, .62, 50); if (n) { e.dry = 0; if (Math.random() < dt * 9) fx.smoke(a.copy(p).add(b.set(rand(-1, 1), rand(0, 1), rand(-1, 1))), d.set(rand(-.6, .6), rand(1.6, 3), rand(-.6, .6)), rand(1.2, 2.2), rand(1.6, 2.8), .30, 0, 2.7); } else e.dry = (e.dry || 0) + dt;
  for (const q of game.enemies) if (!q.dead && q.burn > 0 && q.p.distanceTo(p) < 2.4) q.burn = max(0, q.burn - dt * 6); const P = game.player; if (!P.dead && !P.car) { a.copy(P.mid).sub(e.noz); const L = b.copy(p).sub(e.noz).length(), t = clamp(a.dot(b.divideScalar(L)), 0, L); if (a.addScaledVector(b, -t).length() < .9) { P.heat = max(0, P.heat - dt * 34); P.v.addScaledVector(b, dt * 9); e.wetHim = (e.wetHim || 0) + dt; if (Math.random() < dt * 14) fx.smoke(P.mid, d.set(rand(-1, 1), 2, rand(-1, 1)), 1, 1.6, .3, 0, 2.6); if (e.wetHim > .5 && !e.told) { e.told = 1; tell(e, 'wet', 2); game.later(9, () => { e.told = 0; e.wetHim = 0; }); } } }
}
function fireman(e, dt, w) {
  const c = dept.c, B = e.body; if (e.sayT > 0) { e.sayT -= dt; B.talk = 1; } else B.talk = 0; e.age2 = (e.age2 || 0) + dt; if (e.burn > 0) { e.burn = max(0, e.burn - dt * 3); } if (c.gone || dept.st === 'lost') { quit(e); return; } const s = dept.site, packing = dept.st === 'pack', sd = e.seat0 % 2 ? -1 : 1; const at = (lx, lz) => c.world(lx, 0, lz, a);
  if (packing && (e.role !== 'hose' || !e.line)) { // back into the cab, each at the own door
    const S = c.m.seats[e.seat0], X = S[0] > 0 ? 1 : -1; e.look = null; e.stance = null; e.do(null); if (beside(e, X * (c.hw + .6), S[2], w, 3.3, .6, dt) || e.age2 - (e.pk ||= e.age2) > 22) { e.aboard = 1; vanish(e); sit(c, e.seat0, 'fireman', { seed: SEED[e.seat0] * 1e4 | 0, keep: 1 }); sfx.door(c.p, 0); } if (w.sp) e.turn(atan2(w.x, w.z), 7, dt); return; }
  switch (e.role) {
    case 'pump': { if (beside(e, c.hw + .62, .54, w, 2.6, .35, dt)) { at(0, .54); face(e, a.x, a.z, 6, dt); if ((e.at = (e.at || 0) - dt) < 0) { e.at = rand(5, 11); e.do(e.clip === 'potter' ? null : 'potter'); } e.look = e.clip ? null : s; } else { e.do(null); e.turn(atan2(w.x, w.z), 7, dt); } break; }
    case 'chief': { d.copy(s).sub(c.p).setY(0).normalize(); const side = e.side ||= Math.random() < .5 ? 1 : -1; const x = c.p.x + d.x * 7.5 + d.z * side * 3, z = c.p.z + d.z * 7.5 - d.x * side * 3; const f = (e.lt = (e.lt || 0) - dt) < 0 ? (e.lt = .6, e.hotAt = nearest(e.p, 5.5)) : e.hotAt; if (f) { w.x = e.p.x - f.p.x; w.z = e.p.z - f.p.z; w.sp = 2.2; } if (!w.sp && walk(e, x, z, w, 2.2, 1.4, dt)) { face(e, s.x, s.z, 4, dt); e.look = s; if ((e.at = (e.at || 1) - dt) < 0) { e.at = rand(4, 8); e.stance = e.stance ? null : PO.point; e.stanceU = true; if (Math.random() < .75) tell(e, 'chief', 2); } } else if (w.sp) { e.stance = null; e.turn(atan2(w.x, w.z), 6, dt); } break; }
    default: hoseman(e, dt, w, sd, packing);
  }
}
function hoseman(e, dt, w, sd, packing) {
  const c = dept.c, tap = c.world(sd * 1.33, .84, .54, e.tap ||= new V3()), tx = sd * (c.hw + .8); if (!e.line) { e.look = null; if (beside(e, tx, .54, w, 4, .5, dt)) { face(e, tap.x, tap.z, 9, dt); if ((e.ph2 += dt) > .15 && e.clip !== 'lift') e.do('lift', 1.5); if (e.ph2 > 1.3) { e.do(null); e.give('g_nozzle'); e.line = new Hose(tap); e.water = new Water(); e.noz = new V3(); e.stance = PO.hose; e.stanceU = false; if (Math.random() < .7) tell(e, 'water', 2); } } else e.turn(atan2(w.x, w.z), 8, dt); return; }
  // where to
  e.th = (e.th || 0) - dt; if (!packing && e.th < 0) { e.th = .5; const f = e.tar; const cur = f && nearest(f, 3.4); if (!cur || hypot(cur.p.x - e.p.x, cur.p.z - e.p.z) > 21) { let q = nearest(e.p, 24); if (!q || hypot(q.p.x - c.p.x, q.p.z - c.p.z) > 74) q = nearest(b.copy(c.p).lerp(s0(e), .35), 72); e.tar = q ? q.p : null; e.goal = null; if (e.tar) for (const m of dept.crew) if (m !== e && m.tar && m.tar.distanceTo(e.tar) < 4) { const alt = nearest(b.copy(e.tar).add(d.set(rand(-1, 1), 0, rand(-1, 1)).normalize().multiplyScalar(9)), 7); if (alt) e.tar = alt.p; } } else e.tar.lerp(cur.p, .5); if (e.tar && !e.goal) e.goal = post(e, e.tar) || e.p.clone(); const h = nearest(e.p, 4.2); if (h) { e.back = h.p; e.goal = null; } else e.back = null; }
  let open = false; const T = e.tar; if (packing) { e.aimAt = null; e.look = null; if (beside(e, tx, .54, w, 3, .9, dt) || (e.pk2 = (e.pk2 || 0) + dt) > 18) { drop(e); e.tool?.dispose(); e.tool = null; e.stance = null; e.goal = null; return; } }
  else if (e.back) { w.x = e.p.x - e.back.x; w.z = e.p.z - e.back.z; w.sp = 1.7; e.goal = null; } else if (T && e.goal) { const d1 = hypot(T.x - e.p.x, T.z - e.p.z); if (!walk(e, e.goal.x, e.goal.z, w, d1 < 16 ? 1.5 : 3.6, .7, dt)) { if ((e.stuck = hypot(e.v.x, e.v.z) < .3 ? (e.stuck || 0) + dt : 0) > 2.5) { e.goal = e.p.clone(); e.stuck = 0; } } open = d1 < 19; }
  if (T && !packing) { face(e, T.x, T.z, 5, dt); e.look = T; Water.aim(e.noz.lengthSq() ? e.noz : e.mid, T, e.dir2 ||= new V3()); (e.dirN ||= new V3(0, .2, 1).applyAxisAngle(b.set(0, 1, 0), e.yaw)).lerp(e.dir2, 1 - Math.exp(-3.5 * dt)).normalize(); e.aimAt = (e.aimP ||= new V3()).copy(e.noz.lengthSq() ? e.noz : e.mid).addScaledVector(e.dirN, 6); } else { e.aimAt = null; if (w.sp) e.turn(atan2(w.x, w.z), 6, dt); }
  e.open = open && !!T;
}
const s0 = e => dept.site;
/** after the bodies have moved: hoses follow the hands, water flies */
function lines(dt) {
  for (const e of dept.crew) if (e.line && !e.dead) { const t = e.tool; if (!t || t.off) continue; t.muzzle(e.noz); d.set(0, 0, 1).applyQuaternion(t.q); if (e.body.dist < 110) { b.set(e.p.x - sin(e.yaw) * .9, e.p.y, e.p.z - cos(e.yaw) * .9); e.line.step(b, a.copy(t.pos).addScaledVector(d, -.02), d); } const go = e.open && e.tar; if (e.water.step(dt, e.noz, e.dirN || d, go ? e.tar : e.water.hit, go)) soak(e, dt); if (go) sound(e, 'hose', e.noz, .9, 1, { far: 1.6 }); }
}

// ---------- once a frame ----------
let slow = 0;
export function tickDept(dt) {
  const D = dept, c = D.c, P = game.player; if (!c || dt <= 0) return; D.t += dt; slow -= dt; const beat = slow < 0; if (beat) slow = .5;
  if (c.gone || c.dead && D.st !== 'lost') { if (D.st !== 'lost') { D.st = 'lost'; D.t = 0; for (const e of [...D.crew]) if (!e.dead) quit(e); } if (D.t > 40 && (c.gone || c.p.distanceTo(P.p) > 180) && unseen(D.x, c.p.y, D.z, 130) && !D.h.gone) parkEngine(); return; }
  if (c.beacon && day.lamps > .05) { const k = Math.pow(max(0, sin(time.t * 7.4)), 6), q = Math.pow(max(0, sin(time.t * 7.4 + 3.14)), 6); c.world(.5, 2.8, 3.3, a); glow(a.x, a.y, a.z, 17, 5.5 * k * day.lamps, .10 * k, .05 * k); c.world(-.5, 2.8, 3.3, a); glow(a.x, a.y, a.z, 17, .05 * q, .22 * q, 3.4 * q * day.lamps); }
  switch (D.st) {
    case 'idle': if (beat) { const m = blaze(); if (m && (m.n > 1 || wild.cells > 420)) { D.hot += .5; if (D.hot > 11) callOut(m); } else D.hot = max(0, D.hot - .5); } break;
    case 'call': if (D.t > 2.6) { D.door.to = 1; D.st = 'roll'; D.t = 0; c.beacon = 1; c.lamps(1, 1, 0, 0); for (let i = 0; i < 4; i++) sit(c, i, 'fireman', { seed: SEED[i] * 1e4 | 0, keep: 1 }); } break;
    case 'roll': if (D.door.s > .985 && D.t > 3.4) { const m = blaze() || D.site; D.site.copy(m); const to = reachable(D.site); c.siren = 1; if (to && go(to, { fast: 1.42 })) { D.st = 'drive'; D.to = to; D.t = 0; c.onArrive = arrived; sfx.horn(c); } else { c.siren = 0; c.beacon = 0; D.st = 'pack2'; D.t = 0; } } break;
    case 'drive': if (beat) { if (D.t > 9 && D.door.to && hypot(c.p.x - D.x, c.p.z - D.z) > 22) D.door.to = 0; const f = nearest(D.site, 130); D.cold = f ? 0 : (D.cold || 0) + .5; const l = hypot(c.p.x - D.site.x, c.p.z - D.site.z); if (D.cold > 5) { D.cold = 0; radio('Dispatch', "Engine One, disregard. Caller says the fire just went out. All of it.", { tones: 0, wait: 30 }); homeward(); } else if (!c.T.tag && traffic.has(c) || !traffic.has(c) && !loose.has(c)) { const to = reachable(D.site); if (!to || !go(to, { fast: 1.42 })) arrived(); else c.onArrive = arrived; } else if (l < 30 && c.T.v < .4) { D.wait = (D.wait || 0) + .5; if (D.wait > 5) arrived(); } else D.wait = 0; if (D.t > 260) arrived(); } break;
    case 'work': for (let i = 0; i < 4; i++) if (c.crew[i] && D.t > .5 + i * .45) unload(i); if (beat) { const f = nearest(D.site, 95); D.cold = f ? 0 : D.cold + .5; if (f && D.t > 6 && D.crew.length && !D.crew.some(e => e.role === 'hose' && !e.dead && (e.open || e.goal || e.t < 9))) D.idle = (D.idle || 0) + .5; else D.idle = 0; if (D.cold > 7 || D.idle > 14 || D.t > 300 || D.t > 8 && !D.crew.some(e => !e.dead)) { D.st = 'pack'; D.t = 0; const ch = D.crew.find(e => e.role === 'chief' && !e.dead) || D.crew.find(e => !e.dead); if (ch) tell(ch, 'done', 2); radio('Engine One', D.cold > 7 ? "Dispatch, Engine One. Fire's out. We're packing up." : "Dispatch, Engine One. We can't reach the rest of it from the road.", { wait: 25 }); } } break;
    case 'pack': if (D.crew.every(e => e.dead || e.aboard || e.folk || e.disposed) || D.t > 45) { for (const e of D.crew) if (!e.aboard && !e.dead && !e.folk) { drop(e); vanish(e); } D.crew = D.crew.filter(e => e.dead); if (D.t > 2 && !homeward() && c.T) c.T.tag = 0; } break;
    case 'home': if (beat) { const l = hypot(c.p.x - D.x, c.p.z - D.z); if (l < 34) D.door.to = 1; if (c.p.distanceTo(P.p) > 170 && unseen(c.p.x, c.p.y, c.p.z, 260) && unseen(D.x, c.p.y, D.z, 60) || D.t > 420) { parkEngine(); break; } if (!c.T?.tag || !traffic.has(c) && !loose.has(c)) { if (l < 2.5) parkEngine(); else if (!homeward() && c.p.distanceTo(P.p) > 60 && unseen(c.p.x, c.p.y, c.p.z, 200)) parkEngine(); } } break;
    case 'in': if (D.t > 1.5) { D.door.to = 0; for (const i in c.crew) if (c.crew[i]) { vanish(c.crew[i]); c.crew[i] = null; } } if (D.door.s < .02) { const [x, z] = on(LX, 0), l = hypot(P.p.x - x, P.p.z - z); if (l > 9 || !(P.p.y < D.h.it.by + 5)) parkEngine(); } break;
    case 'pack2': if (D.t > 3) parkEngine(); break;
  }
  lines(dt);
}
function arrived() { const D = dept, c = D.c; D.st = 'work'; D.t = 0; D.cold = 0; D.idle = 0; c.siren = 0; c.hold = 1; c.onArrive = null; if (c.T) c.T.sig = 0; radio('Engine One', 'Engine One on scene. Heavy smoke, flames showing.', { wait: 18 }); }
/** home again: into the bay nose first */
function homeward() {
  const D = dept, c = D.c; c.siren = 0; c.beacon = 0; c.hold = 0; D.st = 'home'; D.t = 0; const [qx, qz] = on(LX, 16.4), q = nearRoad(qx, qz, 20, r => r.c === 'street'), here = nearRoad(c.p.x, c.p.z, 60); if (!q || !here) return false;
  const f = [-sin(D.yaw), -cos(D.yaw)], i = D.h.it, zq = (q.x - i.x) * -f[0] + (q.z - i.z) * -f[1], R = 6.6; let best = null; // f: into the bay, zq: from the middle of the house to the middle of the street
  for (const k of [1, -1]) {
    const t = [q.dx * k, q.dz * k], left = t[0] * f[1] - t[1] * f[0] < 0, lane = left ? 1.9 : 2.7, cx = q.x - f[0] * lane, cz = q.z - f[1] * lane, P = [], back = left ? R + 3 : R + 21; // the corner between the street and the way into the bay
    if (!left) for (let n = 1; n < 8; n++) { const x = n / 8, u = (1.9 + lane) * (1 - S5(x)), v = -R - 20 * (1 - x), m = -(1.9 + lane) * 6 * x * (1 - x) / 20, l = hypot(1, m); P.push([cx + t[0] * v + f[0] * u, cz + t[1] * v + f[1] * u, (t[0] + f[0] * m) / l, (t[1] + f[1] * m) / l, 5]); }
    for (let n = 0; n <= 8; n++) { const w = n / 8 * PI / 2, v = (sin(w) - 1) * R, u = (1 - cos(w)) * R; P.push([cx + t[0] * v + f[0] * u, cz + t[1] * v + f[1] * u, t[0] * cos(w) + f[0] * sin(w), t[1] * cos(w) + f[1] * sin(w), 3]); }
    const end = lane + zq + 2.1; for (let s = R + 1.5; s < end; s += 1.5) P.push([cx + f[0] * s, cz + f[1] * s, f[0], f[1], 2.4]); P.push([cx + f[0] * end, cz + f[1] * end, f[0], f[1], 0]);
    const to = { r: q.r, s: clamp(q.s - k * back, 1, q.r.len - 1) }, L = way({ r: here.r, s: here.s }, to); if (!L?.length) continue; const e = L[L.length - 1]; if ((e.s1 > e.s0 ? 1 : -1) !== k) continue; const len = L.reduce((n, x) => n + abs(x.s1 - x.s0), 0); if (!best || len < best.len) best = { len, to, P };
  }
  if (!best || !go(best.to, { fast: .95, tail: best.P })) return false; c.onArrive = () => { D.st = 'in'; D.t = 0; sfx.engineOff(c); }; return true;
}
export const deptInfo = () => ({ st: dept.st, t: +dept.t.toFixed(1), hot: dept.hot, v: +(dept.c?.T?.v || 0).toFixed(1), at: dept.c && [Math.round(dept.c.p.x), Math.round(dept.c.p.z)], site: [Math.round(dept.site.x), Math.round(dept.site.z)], crew: dept.crew.map(e => e.role + (e.dead ? '+' : e.open ? '*' : e.aboard ? '^' : e.line ? '~' : '')).join(' ') });
