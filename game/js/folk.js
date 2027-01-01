// The residents: who does what at which hour, sidewalk walkers, small talk, and how people take fright. They run, freeze in terror, cower,
// gather to stare at a fire, or hit back; deputies draw when somebody harms the innocent.
import { hypot } from './num.js';
import { V3, rand, clamp, angDiff, time, camera, quality } from './core.js';
import { A, clips } from './anim.js';
import { Person, PO, fight, pocket } from './person.js';
import { heightAt, raycast, solids } from './land.js'; import { kit } from './kit.js'; import { world } from './place.js';
import { nodes, roadPoint, nearRoad } from './roads.js'; import { fires } from './fx.js'; import { day } from './day.js'; import { h11 } from './lamps.js';
import { game, say } from './state.js'; import { L as SAY, CHAT, FARM, speak, tell, nameOf } from './talk.js';
const { sin, cos, atan2, abs, max, min, floor, PI } = Math, D2 = PI / 180, a = new V3(), b = new V3();

// ---------- the places where somebody can be ----------
/** {i, x, z, y, yaw, m models, do 'stay'|'seat'|'tour', acts [[clip, from s, to s], ..], tool, from, to, p chance, r free radius, seat height, grp talkers, out way outside, shop, inn} */
export const spots = []; export const law = { lvl: 0, t: 0 }; const MEN = ['farmer', 'farmhand', 'hunter', 'worker', 'mechanic', 'shopkeeper'], WOMEN = ['mother', 'teacher', 'youngwoman', 'oldlady'], ALL = [...MEN, ...WOMEN], SIT = [...MEN, 'mother', 'youngwoman', 'pastor']; // skirts do not sit well
const toWorld = (it, x, z) => { const s = sin(it.rot * D2), k = cos(it.rot * D2), q = it.s || 1; return [it.x + (x * k + z * s) * q, it.z + (z * k - x * s) * q]; };
const NEAR = []; const clear = (x, z, r) => !solids.near(x - r, z - r, x + r, z + r, NEAR).some(o => !o.ghost && o.y1 > heightAt(x, z) + .35 && o.y0 < heightAt(x, z) + 1.6 && inside(o, x, z, r));
function inside(o, x, z, r) { const dx = x - o.x, dz = z - o.z; if (o.k === 2) return hypot(dx, dz) < (o.rad ?? o.hx) + r; const lx = dx * o.c - dz * o.s, lz = dx * o.s + dz * o.c; return abs(lx) < o.hx + r && abs(lz) < o.hz + r; }
function spot(x, z, yaw, o) { // moves aside when something stands there
  if (!o.inn && o.do !== 'seat') { let ok = clear(x, z, .42); for (let k = 0; !ok && k < 14; k++) { const an = k * 2.4, d = .5 + k * .16, X = x + sin(an) * d, Z = z + cos(an) * d; if (clear(X, Z, .42)) { x = X; z = Z; ok = true; } } if (!ok) return null; }
  const s = { i: spots.length, x, z, yaw, do: 'stay', acts: [[null, 6, 14]], from: 8, to: 18, p: .6, m: ALL, ...o }; s.r1 = h11(s.i * 7.31 + 1.7); s.r2 = h11(s.i * 3.17 + 9.1); spots.push(s); return s;
}
const front = (h, lx, out) => { const B = h.it.m.bb, p = toWorld(h.it, lx, B[5] + out); return p; };
const yawOf = r => r * D2;
/** two or three people who talk with each other */
function talkers(x, z, o = {}, n = 2, r = .62) { const grp = { who: [], i: 0, t: 0, line: null, k: 0, chat: o.chat }, a0 = h11(x * 1.7 + z) * 6.28; const l = []; for (let i = 0; i < n; i++) { const an = a0 + i * 2 * PI / n + (n === 3 ? .3 * i : 0), X = x + sin(an) * r * (n === 3 ? 1.15 : 1), Z = z + cos(an) * r * (n === 3 ? 1.15 : 1); const s = spot(X, Z, an + PI, { ...o, m: o.ms?.[i] || o.m || ALL, grp }); if (s) l.push(s); } return l; }
const TALK = [['talk', 4, 9], ['story', 5, 10], [null, 3, 8]];
export function makeSpots() {
  spots.length = 0; const by = world.by, list = n => by[n] || [], B = k => kit.builds.find(h => h.b.k === k), R = (it, k = 0) => h11(it.x * 1.31 + it.z * 2.17 + k * 5.3);
  // inside the shops: somebody behind each counter, guests on some of the seats
  const CL = { gas: ['shopkeeper', 'mechanic'], drug: ['shopkeeper', 'teacher'], hard: ['farmer', 'worker'], grocery: ['mother', 'oldlady'], diner: ['waitress'], bar: ['mechanic', 'hunter'], bakery: ['shopkeeper', 'waitress'], stop: ['waitress', 'shopkeeper'] };
  for (const S of world.shops) { const h = S.h, kind = /gas/.test(h.b.k) ? 'gas' : /pharm/.test(h.b.k) ? 'drug' : /hardw/.test(h.b.k) ? 'hard' : /groc/.test(h.b.k) ? 'grocery' : /diner/.test(h.b.k) ? 'diner' : /tavern/.test(h.b.k) ? 'bar' : /bakery/.test(h.b.k) ? 'bakery' : 'stop'; S.kind = kind; const out = (h.doors || []).filter(d => d.shop).slice(0, 1).flatMap(d => { const n = b.set(d.ax.z, 0, -d.ax.x); const inn = (S.at.x - d.c.x) * n.x + (S.at.z - d.c.z) * n.z > 0 ? -1 : 1; return [[d.c.x - n.x * inn * .9, d.c.z - n.z * inn * .9], [d.c.x + n.x * inn * 2.6, d.c.z + n.z * inn * 2.6]]; });
    S.out = out; S.spot = spot(S.clerk.x, S.clerk.z, yawOf(S.face), { y: S.clerk.y, inn: S, clerk: 1, m: [CL[kind][floor(R(h) * CL[kind].length)]], p: 1, from: 0, to: 24, acts: [[null, 8, 20], ['wash', 4, 9]], out, name2: 1, k2: 1 });
    S.seats.forEach((q, i) => { const bar = kind === 'bar', m = kind === 'stop' ? MEN : bar ? ['farmhand', 'hunter', 'worker', 'mechanic', 'farmer'] : SIT; spot(q.p.x, q.p.z, yawOf(q.r), { y: q.p.y, inn: S, do: 'seat', seat: q.y, up: [q.up.x, q.up.z], m, p: bar ? .42 : .30, from: bar ? 16 : 6.5, to: bar ? 24 : 21, top: h11(i * 3.3) < .45 ? 'eat' : 'coffee', out }); });
    if (kind !== 'bar' && kind !== 'diner') spot(S.at.x + (R(h, 3) - .5) * 2.6, S.at.z + (R(h, 4) - .5) * 1.4, yawOf(S.face + 180 + (R(h, 5) - .5) * 240), { y: S.at.y, inn: S, m: ALL, p: .4, from: 8, to: 20, acts: [[null, 5, 12], ['pay', 0, 0]], out }); }
  // benches, telephone, soda machine
  for (const it of list('bench')) spot(...toWorld(it, R(it) < .5 ? -.42 : .42, .06), yawOf(it.rot), { do: 'seat', seat: .45, up: toWorld(it, 0, .8), y: it.by, p: .5, from: 8, to: 19.5, m: SIT, top: R(it, 2) < .3 ? 'coffee' : null });
  for (const it of list('phonebooth')) spot(...toWorld(it, 0, .82), yawOf(it.rot + 180), { p: .4, from: 9, to: 22, tool: 'g_receiver', acts: [['phone', 12, 40]], m: ['youngwoman', 'worker', 'hunter', 'mother', 'farmhand'] });
  for (const it of list('vending')) spot(...toWorld(it, .1, .95), yawOf(it.rot + 180), { p: .35, from: 9, to: 21, acts: [['pay', 0, 0], [null, 6, 12], ['coffee', 8, 14]], tool: 'it_soda', m: ['farmhand', 'youngwoman', 'worker', 'mechanic'] });
  for (const it of list('lawnchairs')) for (const [lx, lz, r] of [[-.75, 0, 14], [.65, .1, -20]]) spot(...toWorld(it, lx, lz), yawOf(it.rot + r), { do: 'seat', seat: .40, y: it.by, up: toWorld(it, lx, lz + .8), p: .7, from: 9, to: 20.5, m: ['farmer', 'mechanic', 'hunter', 'mother'], top: r > 0 ? 'coffee' : 'smoke', tool: r > 0 ? null : 'g_smoke' });
  for (const it of list('patio')) for (const [lx, lz, r] of [[-.75, .1, 80], [.7, -.25, -95]]) if (R(it, lx) < .6) spot(...toWorld(it, lx, lz), yawOf(it.rot + r), { do: 'seat', seat: .45, y: it.by, up: toWorld(it, lx * 1.9, lz), p: .45, from: 8, to: 19, m: ['mother', 'farmer', 'shopkeeper'], top: 'coffee' });
  // around the houses
  for (const it of list('chopblock')) spot(...toWorld(it, 0, .78), yawOf(it.rot + 180), { p: .34, from: 8, to: 17.5, tool: 's_axe', acts: [['chop', 14, 30], [null, 5, 9]], m: ['farmhand', 'farmer', 'hunter', 'worker'], noise: 'chop' });
  for (const it of [...list('laundry2'), ...list('clothesline')]) spot(...toWorld(it, (R(it) - .5) * 2, .55), yawOf(it.rot + 180), { p: .3, from: 9, to: 16, acts: [['wash', 8, 16], [null, 4, 8], ['potter', 5, 9]], m: ['mother', 'oldlady', 'youngwoman'] });
  for (const it of list('handpump')) spot(...toWorld(it, .1, .75), yawOf(it.rot + 180), { p: .16, from: 7, to: 18, acts: [['wash', 10, 18], [null, 4, 7]], m: ['farmhand', 'mother', 'farmer'] });
  for (const it of list('mailbox')) if (R(it) < .2) spot(...toWorld(it, .15, .75), yawOf(it.rot + 180), { p: .3, from: 10, to: 14, tool: 'g_paper', acts: [[null, 10, 25]], m: ALL });
  for (const h of kit.builds) if (h.home && !h.old && h.b.k !== 'barnhouse') { const u = R(h, 1), trailer = /trailer/.test(h.b.k), town = abs(h.x) < 330 && abs(h.z) < 160, bb = h.it.m.bb, w = bb[3] - bb[0], side = u < .5 ? -1 : 1, lx = side * w * (.18 + .3 * R(h, 2)), out = 3.2 + 3.5 * R(h, 3), kind = R(h, 4), [x, z] = front(h, lx, out), yaw = yawOf(h.r) + (R(h, 5) - .5) * 5;
    if (kind < .22) spot(x, z, yaw, { p: .5, from: 8.5, to: 17.5, tool: 'g_rake', acts: [['rake', 14, 34], [null, 5, 9]], m: ['farmer', 'farmhand', 'shopkeeper', 'teacher', 'mother'], noise: 'rake' });
    else if (kind < .34) spot(x, z, yaw, { p: .5, from: 8, to: 17, tool: 'g_hoe', acts: [['dig', 12, 26], [null, 5, 9], ['potter', 6, 12]], m: ['oldlady', 'farmer', 'mother'] });
    else if (kind < .48) spot(...front(h, lx * .4, .9), yawOf(h.r) + .4, { p: .45, from: 7, to: 21.5, tool: 'g_mug', acts: [['coffee', 12, 24], [null, 8, 16]], m: ALL });
    else if (kind < .60) spot(...front(h, lx * .4, 1.0), yawOf(h.r) - .3, { p: .45, from: 9, to: 23, tool: 'g_smoke', acts: [['smoke', 14, 28], [null, 6, 10]], m: ['mechanic', 'worker', 'hunter', 'mother', 'thief'] });
    else if (kind < .70) spot(...front(h, lx * .3, .8), yawOf(h.r) + PI * .9, { p: .4, from: 8, to: 18, tool: 'g_broom', acts: [['sweep', 12, 26], [null, 4, 8]], m: ['mother', 'oldlady', 'shopkeeper'], noise: 'sweep' });
    else if (kind < .84 && (town || trailer)) talkers(...front(h, lx * 1.4, out + 1.2), { p: .4, from: 9, to: 19.5, acts: TALK, m: ALL, grp: 1 }, R(h, 7) < .25 ? 3 : 2);
    else if (trailer) spot(x, z, yaw, { p: .5, from: 9, to: 18, acts: [['potter', 10, 22], [null, 6, 10]], m: ['mechanic', 'farmhand', 'worker'], tool: null }); }
  // farms: forking hay, buckets for the animals, a look at the engine, talk by the barn
  for (const h of kit.builds) if (/^(barn1|barn2|barn3|polebarn|machshed|hayshed|coopchick)$/.test(h.b.k) && !h.old) { const u = R(h, 1), p = front(h, (R(h, 2) - .5) * 4, 2.4 + R(h, 3) * 2), y = yawOf(h.r) + (R(h, 4) - .5) * 4, m = ['farmer', 'farmhand', 'hunter', 'worker'];
    if (/coop/.test(h.b.k)) spot(...p, y, { p: .5, from: 7, to: 18, tool: 's_bucket', acts: [['potter', 8, 14], [null, 5, 9]], m: ['mother', 'oldlady', 'farmhand'] });
    else if (u < .35) spot(...p, y, { p: .6, from: 6.5, to: 18, tool: 'g_fork', acts: [['dig', 12, 28], [null, 5, 9]], m });
    else if (u < .6) { const t = list('trough').map(i => [hypot(i.x - p[0], i.z - p[1]), i]).sort((q, r) => q[0] - r[0])[0]; const far = t && t[0] < 70 && t[0] > 6 ? toWorld(t[1], 0, 1.1) : front(h, 9, 14); spot(...p, y, { do: 'tour', way: [[...p, y, 'potter', 7], [...far, null, 'potter', 6]], p: .6, from: 6, to: 18.5, tool: 's_bucket', m }); }
    else if (u < .8) talkers(p[0], p[1], { p: .5, from: 7, to: 18, acts: TALK, m, chat: FARM });
    else spot(...p, y, { p: .5, from: 8, to: 18, acts: [['potter', 12, 24], ['lift', 0, 0], [null, 6, 10]], m }); }
  // well-known places in and around town
  const T = (k, lx, out, turn, o) => { const h = B(k); if (h) return spot(...front(h, lx, out), yawOf(h.r) + turn, o); }, G = (k, lx, out, o, n) => { const h = B(k); if (h) talkers(...front(h, lx, out), o, n); };
  T('firehouse', -4.6, 1.8, .5, { p: 1, from: 7, to: 21, m: ['fireman'], fire: 1, acts: [[null, 10, 20], ['stretch', 0, 0]] }); T('firehouse', 5.6, 2.6, 2.6, { p: .9, from: 8, to: 18, m: ['fireman'], fire: 1, tool: 'g_broom', acts: [['sweep', 14, 26], [null, 6, 10]] }); G('firehouse', -7.5, 4, { p: .8, from: 8, to: 20, m: ['fireman'], fire: 1, acts: TALK });
  T('sheriff', 1.6, 1.6, .2, { p: 1, from: 0, to: 24, m: ['deputy'], law: 1, acts: [[null, 12, 30], ['coffee', 8, 12]] }); T('sheriff', -3.4, 2.4, -.5, { p: .8, from: 7, to: 22, m: ['deputy'], law: 1, tool: 'g_smoke', acts: [['smoke', 14, 24], [null, 8, 16]] });
  T('courthouse', 3, 3.5, 0, { p: .9, from: 8, to: 18, m: ['deputy'], law: 1 }); G('courthouse', -4, 5, { p: .9, from: 8.5, to: 18, acts: TALK, m: ['shopkeeper', 'teacher', 'pastor', 'farmer', 'mother'] }, 3); T('courthouse', 6, 7, 2, { p: .5, from: 9, to: 17, tool: 'g_paper', acts: [[null, 14, 30]], m: ALL });
  T('postoffice', 2.5, 1.6, 1.2, { p: .6, from: 9, to: 17, tool: 'g_paper', acts: [[null, 12, 25]], m: ALL }); G('postoffice', -4, 2.6, { p: .5, from: 9, to: 17, acts: TALK });
  T('church', 1.4, 2.6, 0, { p: .8, from: 8, to: 18, m: ['pastor'], tool: 'g_book', acts: [[null, 14, 30], ['stretch', 0, 0]] }); G('church', -5, 6, { p: .5, from: 9, to: 17, acts: TALK, m: ['oldlady', 'mother', 'farmer', 'teacher'] });
  list('grave').concat(list('graveb'), list('gravec')).forEach((it, i) => { if (i % 6 === 2) spot(...toWorld(it, .1, 1.25), yawOf(it.rot + 180), { p: .35, from: 9, to: 18, acts: [[null, 14, 40], ['cry', 8, 14]], m: ['oldlady', 'mother', 'farmer', 'hunter'], sad: 1 }); });
  T('school', 2, 2.2, .2, { p: .9, from: 7.5, to: 16, m: ['teacher'], tool: 'g_book' }); G('school', -9, 4, { p: .6, from: 8, to: 16, acts: TALK, m: ['teacher', 'mother', 'youngwoman'] });
  T('motel', -6, 1.2, .1, { p: .6, from: 10, to: 24, m: ['thief', 'worker', 'hunter'], tool: 'g_smoke', acts: [['smoke', 14, 26], [null, 8, 14]] }); T('motel', 9, 1.6, -.4, { p: .5, from: 9, to: 21, m: ['youngwoman', 'mother'], acts: [[null, 10, 20], ['phone', 12, 20]], tool: null });
  T('garage', -2.5, 2.4, 2.9, { p: .9, from: 8, to: 18, m: ['mechanic'], tool: 's_wrench', acts: [['potter', 10, 24], [null, 6, 12], ['wash', 6, 10]] }); T('garage', 4, 3.6, .8, { p: .6, from: 8, to: 18, m: ['mechanic', 'farmhand'], tool: 'g_smoke', acts: [['smoke', 14, 24]] });
  G('coop', 2, 3, { p: .8, from: 7, to: 18, acts: TALK, m: ['farmer', 'farmhand', 'hunter'], chat: FARM }); T('coop', -5, 2.2, 1.7, { p: .7, from: 7, to: 18, m: ['farmhand', 'worker'], acts: [['lift', 0, 0], ['potter', 8, 14], [null, 5, 9]] });
  T('theatre', 2.4, 1.3, 1.6, { p: .7, from: 17.5, to: 23.5, m: ['youngwoman'], acts: [[null, 10, 20]] }); G('theatre', -2.6, 1.5, { p: .7, from: 17.5, to: 23.5, acts: TALK, ms: [['farmhand'], ['youngwoman']] }); G('arcade', 1.5, 1.5, { p: .6, from: 14, to: 23, acts: TALK, m: ['farmhand', 'youngwoman', 'thief'] });
  T('tavern', 3, 1.2, .4, { p: .8, from: 17, to: 25, m: ['hunter', 'worker', 'thief'], tool: 'g_smoke', acts: [['smoke', 14, 28], [null, 8, 12]] }); G('tavern', -2.4, 1.4, { p: .6, from: 18, to: 25, acts: [['laugh', 4, 7], ...TALK], m: ['farmhand', 'mechanic', 'hunter'] });
  T('hardware', 3.2, 1.2, 2.9, { p: .6, from: 7.5, to: 18, m: ['farmer', 'worker'], tool: 'g_broom', acts: [['sweep', 12, 24], [null, 8, 14]] }); T('bakery', -2, 1.1, 2.8, { p: .7, from: 6, to: 11, m: ['shopkeeper'], tool: 'g_broom', acts: [['sweep', 12, 24], [null, 8, 14]] }); G('diner', -6, 2.4, { p: .7, from: 7, to: 21, acts: TALK }); T('barber', 1.6, 1.1, .2, { p: .7, from: 9, to: 18, m: ['shopkeeper'], acts: [[null, 14, 30]] }); T('bank', -2, 1.2, 0, { p: .5, from: 9, to: 16, m: ['deputy', 'shopkeeper'] }); T('antiques', 0, 1.1, 2.6, { p: .5, from: 9, to: 18, m: ['oldlady', 'teacher'], acts: [[null, 10, 20], ['potter', 6, 10]] });
  T('gasstore', -4, 1.4, .3, { p: .7, from: 9, to: 21, m: ['farmhand', 'mechanic'], tool: 'g_smoke', acts: [['smoke', 14, 24], [null, 6, 10]] }); T('truckstop', 6, 2, .4, { p: .8, from: 0, to: 24, m: ['worker', 'hunter', 'mechanic'], tool: 'g_mug', acts: [['coffee', 14, 24], [null, 8, 14]] }); G('truckstop', -4, 3, { p: .7, from: 6, to: 23, acts: TALK, m: ['worker', 'hunter', 'farmhand', 'mechanic'] }); T('laundromat', 2, 1.2, .4, { p: .6, from: 8, to: 21, m: ['mother', 'youngwoman'], tool: 'g_smoke', acts: [['smoke', 12, 20], [null, 8, 14]] });
  T('sawmill', 6, 5, 1, { p: .8, from: 7, to: 17, m: ['worker'], acts: [['lift', 0, 0], ['potter', 8, 14], [null, 5, 8]] }); G('sawmill', -6, 6, { p: .7, from: 7, to: 17, acts: TALK, m: ['worker', 'farmhand'] }); T('lookout', 1.5, 2.5, 0, { p: .6, from: 8, to: 18, m: ['hunter', 'fireman'], tool: 'g_radio', acts: [[null, 14, 30]] });
  for (const it of list('campfire')) { const n = R(it) < .6 ? 3 : 2, k = R(it, 2); if (k < .8) talkers(it.x, it.z, { p: .75, from: 7, to: 24, acts: [['story', 6, 12], ['laugh', 3, 6], ['coffee', 8, 14], [null, 5, 10]], m: ['hunter', 'farmhand', 'youngwoman', 'worker', 'teacher'] }, n, 1.55); }
  for (const it of list('dock')) spot(...toWorld(it, 0, 1.6), yawOf(it.rot), { inn: null, p: .8, from: 6, to: 20, m: ['farmer', 'hunter'], tool: 'g_rod', acts: [[null, 30, 60]], habit: { arms: ['front'] }, y: it.by });
  for (const it of list('gravelpile')) if (R(it) < .5) spot(...toWorld(it, 0, 4.2), yawOf(it.rot + 180), { p: .7, from: 7, to: 17, tool: 'g_shovel', acts: [['dig', 14, 28], [null, 5, 9]], m: ['worker'] });
  for (const it of list('haywagon')) spot(...toWorld(it, 1.9, .4), yawOf(it.rot - 90), { p: .7, from: 8, to: 18, tool: 'g_fork', acts: [['dig', 12, 24], [null, 5, 9]], m: ['farmhand', 'farmer'] });
  for (const it of list('y_eggs').concat(list('y_upick'))) spot(...toWorld(it, 1.3, .3), yawOf(it.rot), { p: .7, from: 8, to: 18, m: ['oldlady', 'mother', 'farmer'], acts: [[null, 12, 24], ['wave', 0, 0]] });
  for (const it of list('y_yardsale')) { spot(...toWorld(it, 2.2, -2), yawOf(it.rot), { p: .9, from: 8, to: 18, m: ['mother'], acts: [[null, 10, 20], ['wave', 0, 0]] }); talkers(...toWorld(it, -2, -3), { p: .8, from: 9, to: 17, acts: TALK }); }
  for (const it of list('speakerpost').slice(0, 4)) spot(...toWorld(it, .8, .4), yawOf(it.rot), { p: .4, from: 18.5, to: 24, m: ['farmhand', 'youngwoman'] });
  for (const it of list('tyres').concat(list('s_toolcart'))) if (R(it) < .3) spot(...toWorld(it, .2, 1.3), yawOf(it.rot + 180), { p: .5, from: 8, to: 18, m: ['mechanic'], acts: [['potter', 10, 20], [null, 5, 9]] });
  spot(-338, 6.2, -PI / 2 + .3, { p: .7, from: 8, to: 20, m: ['hunter', 'farmhand', 'youngwoman'], acts: [['hail', 6, 12], [null, 5, 9]] }); // somebody wants a lift
  walkNet(); return spots.length;
}
// ---------- sidewalks: a small net of walking lines on both sides of the streets in town ----------
export const net = [];
function walkNet() { net.length = 0; const seen = new Set(); for (const n of nodes) for (const e of n.e) { const r = e.r; if (!/main|street|back/.test(r.c)) continue; const id = r.i + ':' + min(e.s0, e.s1).toFixed(0); if (seen.has(id)) continue; seen.add(id); const s0 = min(e.s0, e.s1), s1 = max(e.s0, e.s1); if (s1 - s0 < 26) continue; for (const sd of [-1, 1]) { const off = sd * (r.hw + (r.c === 'main' ? 1.75 : r.c === 'street' ? 1.3 : .75)), g = 9.5, P = [], n = max(1, Math.round((s1 - s0 - 2 * g) / 12)); for (let i = 0; i <= n; i++) { const q = roadPoint(r, s0 + g + (s1 - s0 - 2 * g) * i / n, off); P.push([q.x, q.z]); } net.push({ P, r, len: s1 - s0, link: [[], []] }); } }
  for (const e of net) for (const k of [0, 1]) { const p = k ? e.P[e.P.length - 1] : e.P[0]; for (const f of net) if (f !== e) for (const j of [0, 1]) { const q = j ? f.P[f.P.length - 1] : f.P[0]; if (hypot(p[0] - q[0], p[1] - q[1]) < 27) e.link[k].push([f, j]); } } }
const walker = { i: -1, do: 'walk', m: ALL, p: 1, from: 0, to: 24, acts: [], r1: 0, r2: 0 };

// ---------- who is there right now ----------
const live = new Map(), gone = new Map(); let sT = 0, scanT = 0, walkers = 0, seed = 1; export const folk = new Set(); export const folkInfo = { n: 0, scan: 0 };
const hourIn = s => { const h = day.h; return s.to > 24 ? h >= s.from || h < s.to - 24 : h >= s.from && h < s.to; };
/** the same people at the same time of day; on another day somebody else */
export const active = s => { if (gone.get(s) === day.count) return false; if (s.inn?.open && !(s.inn.open() > .5)) return false; if (!hourIn(s)) return false; const q = s.grp ? s.grp.id ||= s.i + 1 : s.i; return h11(q * 13.71 + (day.count || 0) * 7.13 + floor(day.h / 4) * 3.3) < s.p; };
const unseen = (x, y, z, near = 34) => { a.set(x, y + 1, z).sub(camera.position); const d = a.length(); if (d > 150) return true; camera.getWorldDirection(b); const k = a.dot(b) / (d || 1); return k < .35 ? d > 9 : d > near && d > 70; };
const LIMIT = { low: 13, high: 24, ultra: 34 };
function born(s, at) {
  const r = h11(s.i * 5.7 + (day.count || 0) * 2.9 + (s.i < 0 ? seed++ * 1.37 : 0)), model = s.m[floor(r * s.m.length) % s.m.length], sd = floor(r * 1e6) + s.i * 131, e = new Person({ model, seed: sd, x: at ? at[0] : s.x, z: at ? at[1] : s.z, y: s.y, yaw: s.yaw, tool: s.tool, left: s.left, habit: s.habit, st: s.do === 'seat' ? 'fixed' : 'live', k: s.law ? { hp: 95, sp: 5, scale: 1, xp: 0, dmg: 6, reach: 22, gun: 1, name: 'Deputy' } : { hp: 48, sp: 4.6, scale: 1, xp: 0, dmg: 6, reach: 1.9, name: 'Resident' } });
  e.name = nameOf(e.woman, h11(sd * .7), h11(sd * 1.9)); e.spot = s; e.folk = true; e.m = 'calm'; e.mt = 0; e.ai = -1; e.at = 0; e.fear = 0; e.nt = rand(0, 5); e.lt = 0; e.keep = 60; const u = h11(sd * 3.3); e.tem = s.law || s.fire ? 'bold' : u < .52 ? 'run' : u < .75 ? 'freeze' : u < .93 || e.woman || model === 'oldlady' ? 'cower' : 'bold'; e.nerve = .35 + .9 * h11(sd * 4.1) + (s.law || s.fire ? .8 : 0);
  const rich = /shopkeeper|teacher|pastor|boss/.test(model) ? 26 : 14; e.pockets = pocket(s.clerk ? 20 : 2, s.clerk ? 48 : rich, { bar: .16, matches: s.tool === 'g_smoke' ? .9 : .14, smokes: s.tool === 'g_smoke' ? .9 : .08, taffy: .12, jerky: .1, apple: .08, bandage: .04 });
  e.brain = live1; e.onHurt = hurt; e.onDeath = died; e.onBurn = () => { e.fear = 3; }; e.onGone = () => { folk.delete(e); if (live.get(s) === e) live.delete(s); if (s.i < 0) walkers--; if (s.grp) s.grp.who = s.grp.who.filter(q => q !== e); };
  if (s.i >= 0) live.set(s, e); else walkers++; if (s.grp) s.grp.who.push(e); folk.add(e);
  if (s.do === 'seat') { e.do('seated'); e.fade = 0; e.body.dist = 1; e.animate(.016, 0); const hy = e.body.at('Hips', a).y - e.p.y; e.seatY = e.p.y = (s.y ?? heightAt(s.x, s.z)) + s.seat + .085 * e.sc - hy; e.top = s.top || null; } else if (s.do === 'walk') e.way = at.way; game.enemies.push(e); return e;
}
/** somebody who wasn't one of the residents so far, a driver or a rescued victim, stays here as one of them. m: how they behave first */
export function adopt(e, m = 'watch', o = {}) {
  e.spot = { i: -1, do: 'stay', x: e.p.x, z: e.p.z, yaw: e.yaw, acts: [[null, 9, 20]], ...o.spot }; if (!e.name) e.name = nameOf(e.woman, h11(e.id * .7), h11(e.id * 1.9)); e.folk = true; e.m = 'calm'; e.mt = 0; e.ai = -1; e.at = 0; e.fear = o.fear ?? 0; e.nt = rand(0, 5); e.lt = 0; e.keep = o.keep ?? 60; e.stay = 1; const u = h11(e.id * 3.3); e.tem = o.tem || (u < .6 ? 'run' : u < .8 ? 'freeze' : e.woman ? 'cower' : 'bold'); e.nerve = o.nerve ?? .5 + .8 * h11(e.id * 4.1); e.brain = live1; e.onHurt = hurt; e.onDeath = died; e.onBurn = () => { e.fear = 3; }; const g = e.onGone; e.onGone = () => { folk.delete(e); walkers--; g?.(); }; walkers++; folk.add(e); e.st = 'live'; e.scene = false; if (!game.enemies.includes(e)) game.enemies.push(e); if (m !== 'calm') { e.fear = max(e.fear, m === 'run' ? 1.6 : .3); mode(e, m); if (m === 'run') { e.scaredOnce = 1; escape(e); e.et = .9; } } return e;
}
function stream(P) {
  const lim = (LIMIT[quality.level] || 24), cam = camera.position; let n = folk.size;
  for (const e of folk) { if (e.dead || e.disposed) continue; const s = e.spot, d = hypot(e.p.x - P.x, e.p.z - P.z), stay = s.i < 0 ? d < 130 : d < 135 && (active(s) || e.m !== 'calm'); if (!stay && unseen(e.p.x, e.p.y, e.p.z) || d > 175) leave(e); }
  for (const S of world.shops) { const s = S.spot, d = hypot(s.x - P.x, s.z - P.z); if (d < 54 && !live.has(s) && active(s) && (fresh || d > 15 || unseen(s.x, s.y, s.z, 14))) return born(s); } // nobody finds an open shop without somebody behind the counter
  if (n >= lim) return; let best = null, bd = 1e9;
  for (const s of spots) { const dx = s.x - P.x, dz = s.z - P.z, d = dx * dx + dz * dz, R = s.inn ? 46 : 108; if (d > R * R || d >= bd || live.has(s) || !active(s)) continue; if (!fresh && !(s.inn ? d > 15 * 15 || unseen(s.x, s.y ?? P.y, s.z, 14) : unseen(s.x, s.y ?? heightAt(s.x, s.z), s.z))) continue; best = s; bd = d; }
  const near = abs(P.x) < 330 && abs(P.z) < 190, h = day.h, want = !near ? 0 : Math.round((h > 7 && h < 18.5 ? 9 : h > 6 && h < 21.5 ? 6 : 1.6) * (lim / 24)); if (walkers < want && (walkers < want * .5 || !best || bd > 1600)) { const w = walkStart(P); if (w) return born(walker, w); }
  if (best) return born(best);
}
let fresh = 0; /** after a jump to another place everybody is there at once */ export const settle = () => { fresh = 24; };
function walkStart(P) { for (let k = 0; k < 6; k++) { const e = net[Math.random() * net.length | 0]; if (!e) return null; const i = Math.random() * e.P.length | 0, p = e.P[i], d = hypot(p[0] - P.x, p[1] - P.z); if (d > 100 || d < (fresh ? 8 : 24) || !(fresh || unseen(p[0], P.y, p[1]))) continue; const f = Math.random() < .5, w = f ? e.P.slice(i) : e.P.slice(0, i + 1).reverse(), at = [p[0], p[1]]; at.way = { pts: w, i: 1, e, end: f ? 1 : 0 }; return at; } return null; }
function nextWay(w) { const L = w.e.link[w.end].filter(l => l[0] !== w.e); if (!L.length) { w.pts = [...w.e.P]; if (w.end) w.pts.reverse(); w.end ^= 1; w.i = 0; return; } const [f, j] = L[Math.random() * L.length | 0]; w.e = f; w.pts = j ? [...f.P].reverse() : [...f.P]; w.end = j ? 0 : 1; w.i = 0; }
export function leave(e) { if (e.disposed) return; e.dispose(); const i = game.enemies.indexOf(e); if (i >= 0) game.enemies.splice(i, 1); }
export function clearFolk() { for (const e of [...folk]) leave(e); live.clear(); gone.clear(); walkers = 0; law.lvl = law.t = 0; dangers.length = events.length = 0; }

// ---------- what frightens people ----------
export const dangers = [], events = []; /** more lasting dangers: functions that call add(p, r, kind, power) */ export const sources = [];
/** something loud or terrible happened at p: kind shot, blast, fire, power, car, body, scream */
export function alarm(p, r, kind, w = 1, who, life = 1.2) { events.push({ p: p.clone(), r, k: kind, w, who, t: life, id: Math.random() }); if (events.length > 24) events.shift(); }
game.noise = (p, kind, w = 1, who) => alarm(p, kind === 'shot' ? 70 : kind === 'blast' ? 110 : 40, kind, w, who);
const add = (p, r, k, w, who) => { if (dangers.length < 90) dangers.push({ p, r, k, w, who }); };
function scan(dt) {
  dangers.length = 0; const P = game.player, S = P.st; for (const f of fires) add(f.p, 7 + f.r * 5, 'fire', .34); for (const f of sources) f(add);
  if (!P.dead) { const hot = P.flaming || P.fly || P.ultT > 0 || S === 'wings' || S === 'slide' || S === 'step' || S === 'dive'; if (hot) add(P.p, P.flaming ? 19 : 13, 'power', P.flaming ? .8 : .34, P); else if (S === 'atk' || P.aiming) add(P.p, 9, 'power', .4, P); else if (law.lvl > 0) add(P.p, 11, 'power', .3, P); }
  for (const e of game.enemies) { if (e.dead) { if (e.t < 45 && !e.gone) add(e.p, 8, 'body', .16); continue; } if (e.burn > 0) add(e.p, 13, 'fire', .6, e); if (e.foe && !e.folk) add(e.p, e.k.gun ? 20 : 13, 'foe', .5, e); }
  for (const v of events) add(v.p, v.r, v.k, v.w, v.who, v.id); for (const e of folk) if (!e.dead && !e.foe && !e.scene) feel(e, dt);
}
function feel(e, dt) {
  let top = null, tv = 0, f = 0; for (const d of dangers) { if (d.who === e) continue; const x = d.p.x - e.p.x, z = d.p.z - e.p.z, y = d.p.y - e.p.y, q = x * x + z * z + y * y * .5; if (q > d.r * d.r) continue; const k = 1 - Math.sqrt(q) / d.r, v = d.w * (.25 + .75 * k) * (e.inn && d.k !== 'blast' && d.k !== 'foe' ? .6 : 1); f += v; if (v > tv) { tv = v; top = d; } }
  if (!top) { e.fear = max(0, e.fear - dt * (e.m === 'calm' ? .4 : .11)); return; } const g = clamp(f, 0, 2.2) / e.nerve; e.why = top; (e.wp ||= new V3()).copy(top.p);
  const loud = top.k === 'blast' || top.k === 'shot'; if (loud && e.heard !== top.p) { e.heard = top.p; e.fear += g * .55; e.start = 1; } else e.fear += g * dt * (top.k === 'fire' ? .8 : 1.1); e.fear = min(e.fear, 2.4);
}
/** people near p are grateful */
game.crime = (p, k) => crime(p, k === 'car' ? .7 : k === 'person' ? 1 : k);
export function cheer(p, kind = 'absorb', r = 26) { let n = 0; for (const e of folk) if (!e.dead && !e.foe && e.p.distanceTo(p) < r) { e.fear *= .3; e.glad = 1; if (n < 2 && tell(e, kind, 2)) n++; if (e.m !== 'calm' && e.m !== 'run') mode(e, 'watch'); } return n; }

// ---------- one person's head ----------
const mode = (e, m) => { if (e.m === m) return; const was = e.m; e.m = m; e.mt = 0; e.stance = null; e.stanceU = false; e.low = m === 'cower'; if (m !== 'calm') { e.top = null; if (e.st === 'fixed') getUp(e); if (e.tool && !e.tool.off && !/revolver|pistol|shotgun/.test(e.tool.name) && m !== 'watch' && m !== 'home') { const t = e.tool; t.drop(); e.tool = null; e.lost = t; game.later?.(40, () => t.dispose()); } } else if (was === 'home' && e.spot.do === 'seat') sitDown(e); e.do(m === 'cower' ? 'cower' : null); };
function getUp(e) { const u = e.spot.up; e.st = 'live'; e.sit = 0; e.do(null); if (u) { e.hop = { a: e.p.clone(), b: new V3(u[0], e.spot.y ?? heightAt(u[0], u[1]), u[1]), t: 0 }; } }
function sitDown(e) { e.stay = 0; if (hypot(e.p.x - e.spot.x, e.p.z - e.spot.z) > 2) { e.stay = 1; return; } e.st = 'fixed'; e.p.set(e.spot.x, e.seatY, e.spot.z); e.yaw = e.spot.yaw; e.v.set(0, 0, 0); e.do('seated'); e.top = e.spot.top || null; }
function goTo(e, x, z, w, sp, r = .5) { const dx = x - e.p.x, dz = z - e.p.z, d = hypot(dx, dz); if (d < r) return true; w.x = dx / d; w.z = dz / d; w.sp = sp * clamp(d / .8, .45, 1); return false; }
const DIRS = Array.from({ length: 10 }, (_, i) => [sin(i * PI / 5), cos(i * PI / 5)]);
/** the way out: away from what is feared, where there is room */
function escape(e) { let bx = 0, bz = 1, bs = -1e9; const w = e.wp || game.player.p, dx = e.p.x - w.x, dz = e.p.z - w.z, l = hypot(dx, dz) || 1; for (const [x, z] of DIRS) { const h = raycast(a.copy(e.p).setY(e.p.y + .8), b.set(x, 0, z), 15); const room = h ? h.t : 15; let s = (x * dx + z * dz) / l * 1.25 + min(room, 12) / 12 * 1.2 + (e.fx ? (x * e.fx + z * e.fz) * .35 : 0) + Math.random() * .1; for (const d of dangers) if (d.k !== 'body') { const X = d.p.x - e.p.x - x * 7, Z = d.p.z - e.p.z - z * 7; if (X * X + Z * Z < d.r * d.r * .3) s -= .5; } if (s > bs) { bs = s; bx = x; bz = z; } } e.fx = bx; e.fz = bz; }
function live1(e, dt, w) {
  const P = game.player, s = e.spot, B = e.body, pd = e.p.distanceTo(P.p), away = e.wp ? hypot(e.p.x - e.wp.x, e.p.z - e.wp.z) : 99; e.mt += dt; if (e.sayT > 0) { e.sayT -= dt; B.talk = 1; } else B.talk = 0; B.fear = clamp(e.fear * 1.1 - .1, 0, 1); e.aimAt = null;
  if (e.hop) { const h = e.hop; h.t += dt * 2.2; e.p.lerpVectors(h.a, h.b, min(1, h.t)); e.v.set(0, 0, 0); if (h.t >= 1) e.hop = null; return; }
  if (e.burn > 0) { w.sp = 5.6; const an = e.id * 2.1 + time.t * 1.7 * e.strafe; w.x = sin(an); w.z = cos(an); if (e.act !== A.panic) { e.act = A.panic; e.actT = 0; e.actS = 1; tell(e, 'hurt', 2); if (e.st === 'fixed') getUp(e); } e.yaw = atan2(w.x, w.z); alarm(e.p, 18, 'fire', .5, e, .3); return; } if (e.act === A.panic) e.act = null;
  // from calm to afraid
  if (e.m === 'calm' && e.fear > .24) { const jump = e.start && e.st !== 'fixed' && !e.tool; e.start = 0; mode(e, 'watch'); if (jump) e.do('duck'); const k = e.why?.k; if (Math.random() < .55) tell(e, k === 'fire' ? 'fire' : k === 'power' ? 'power' : k === 'body' ? 'body' : 'what', 2); }
  if ((e.m === 'watch' || e.m === 'back') && e.fear > .85 && !(e.why?.k === 'fire' && away > 15 && e.fear < 1.6)) { const t = e.scaredOnce ? 'run' : e.tem; if (t === 'bold' && e.why?.who === P && e.hurtBy) return brave(e); if (t === 'bold' && e.k.gun) { mode(e, 'watch'); e.fear = .5; } else { mode(e, t === 'bold' ? 'run' : t); tell(e, t === 'freeze' ? 'freeze' : t === 'cower' ? 'cower' : 'run', 2); } e.scaredOnce = 1; if (e.m === 'run') { e.inWay = s.inn && s.out?.length ? [...s.out] : null; escape(e); e.et = .9; } }
  // somebody points fire or a gun at them
  if (e.m !== 'calm' && e.m !== 'run' && e.m !== 'cower' && pd < 8 && (P.flaming || P.aiming) && abs(angDiff(P.yaw, atan2(e.p.x - P.p.x, e.p.z - P.p.z))) < .45 && !e.up_) { e.up_ = 1; if (e.tem !== 'run') { mode(e, 'hands'); tell(e, 'hands', 2); } else { mode(e, 'run'); escape(e); e.et = .9; } }
  switch (e.m) {
    case 'calm': return calm(e, dt, w, pd);
    case 'watch': { const p = e.wp, k = e.why?.k; e.look = p; if (p) e.turn(atan2(p.x - e.p.x, p.z - e.p.z), 4, dt); if (e.mt > .8 && !e.stance && !e.clip && !e.tool) { const u = h11(e.id * 1.7 + floor(time.t / 9)); e.stance = k === 'fire' && away > 9 ? u < .32 ? PO.head : u < .5 ? PO.point : u < .74 ? PO.scared : null : u < .5 ? PO.scared : null; e.stanceU = true; if (e.stance) e.say2 = rand(2, 7); } if (e.clip && e.over) e.do(null); if ((e.say2 = (e.say2 ?? 3) - dt) < 0) { e.say2 = rand(6, 14); tell(e, k === 'fire' ? 'gawk' : k === 'power' ? 'power' : 'what', 2); }
      const safe = k === 'fire' ? 13 : 8; if (p && away < safe) { w.sp = 1.25; w.x = (e.p.x - p.x) / (away || 1); w.z = (e.p.z - p.z) / (away || 1); } if (e.fear < .06 && e.mt > 5) { if (Math.random() < .5) tell(e, 'after', 1); mode(e, 'home'); } break; }
    case 'run': { if (e.inWay?.length) { if (goTo(e, ...e.inWay[0], w, 3.8, .55)) e.inWay.shift(); if (e.mt > 9) e.inWay = null; } else { e.inWay = null; e.et -= dt; if (e.et < 0) { e.et = .8 + Math.random() * .5; escape(e); } w.x = e.fx || 0; w.z = e.fz || 1; w.sp = e.woman ? 4.9 : e.model === 'oldlady' || e.model === 'farmer' || e.model === 'pastor' ? 3.6 : 5.3; if ((e.say2 = (e.say2 ?? 2) - dt) < 0) { e.say2 = rand(4, 9); tell(e, 'run', 2); } if (e.mt > 5 && away > 42 && e.fear < 1.4) { mode(e, 'back'); e.fear = min(e.fear, .5); } } e.look = null; e.steer(w, dt, .8); if (w.sp) e.turn(atan2(w.x, w.z), 9, dt); return; }
    case 'back': { e.look = e.wp; if (e.wp) e.turn(atan2(e.wp.x - e.p.x, e.wp.z - e.p.z), 3, dt); if (!e.clip && e.mt < .3) e.do('low'); if (e.mt > 6 && e.clip) e.do(null); if (e.fear < .05 && e.mt > 12) mode(e, 'home'); if (e.fear > .9) { mode(e, 'run'); escape(e); e.et = .9; } break; }
    case 'freeze': { e.look = e.wp; e.stance = PO.scared; e.stanceU = true; if (e.wp) e.turn(atan2(e.wp.x - e.p.x, e.wp.z - e.p.z), 2, dt); B.fear = 1; if (away < 5 && e.mt > 1) { w.sp = .7; w.x = (e.p.x - e.wp.x) / (away || 1); w.z = (e.p.z - e.wp.z) / (away || 1); } if (e.mt > 7 && away < 7 && Math.random() < dt * .3) { mode(e, 'run'); escape(e); e.et = .9; } if (e.fear < .05 && e.mt > 6) mode(e, Math.random() < .5 ? 'weep' : 'home'); break; }
    case 'cower': { B.fear = 1; if ((e.say2 = (e.say2 ?? 4) - dt) < 0) { e.say2 = rand(5, 11); tell(e, 'cower', 2); } if (e.why?.k === 'fire' && away < 4.5 && e.mt > 1.5) { mode(e, 'run'); escape(e); e.et = .9; } if (e.fear < .05 && e.mt > 8) mode(e, 'watch'); break; }
    case 'hands': { e.look = P.mid; e.stance = PO.up; e.stanceU = true; B.fear = 1; e.turn(atan2(P.p.x - e.p.x, P.p.z - e.p.z), 5, dt); if (e.mt > 3 && !(P.flaming || P.aiming) || pd > 14) { e.up_ = 0; mode(e, 'run'); escape(e); e.et = .9; } break; }
    case 'weep': { if (!e.clip) e.do('cry'); if (e.mt > 12) mode(e, 'home'); if (e.fear > .5) mode(e, 'watch'); break; }
    case 'home': { if (e.fear > .3) { mode(e, 'watch'); break; } e.look = null; if (s.i < 0) { e.m = 'calm'; e.mt = 0; break; } if (s.do === 'seat' || s.inn) { const u = s.up || [s.x, s.z]; if (!s.inn && e.mt < 60 && !goTo(e, u[0], u[1], w, 1.25, .6)) { e.steer(w, dt); if (w.sp) e.turn(atan2(w.x, w.z), 5, dt); return; } e.stay = 1; mode(e, 'calm'); e.ai = -1; break; } const g = e.gait[0], sp = clips[g].s * B.m.hip.y * e.sc / clips[g].d; if (goTo(e, s.x, s.z, w, sp, .7) || e.mt > 70) { mode(e, 'calm'); e.ai = -1; e.yaw0 = s.yaw; if (s.tool && !e.tool && hypot(e.p.x - s.x, e.p.z - s.z) < 2) { e.lost?.dispose(); e.lost = null; e.give(s.tool, s.left !== true); } } e.steer(w, dt); if (w.sp) e.turn(atan2(w.x, w.z), 5, dt); return; }
  }
  if (pd < .9 && !P.dead) { w.x += (e.p.x - P.p.x) * 2; w.z += (e.p.z - P.p.z) * 2; w.sp = max(w.sp, 1); }
}
function calm(e, dt, w, pd) {
  const s = e.spot, P = game.player, busy = s.do === 'walk' || s.do === 'tour'; e.at -= dt; e.nt -= dt;
  // a glance, a greeting
  if (pd < 9 && !P.dead) { if (e.nt < 0) { e.nt = rand(5, 13); if (Math.random() < .6) e.lt = rand(1.1, 3); } if (pd < 3.6 && !e.hi && !(e.sayT > 0) && abs(angDiff(e.yaw, atan2(P.p.x - e.p.x, P.p.z - e.p.z))) < 1.5) { e.hi = 1; e.lt = 2.6; const h = day.h, H = game.honor || 0; if (H < -25) { tell(e, 'bad'); e.fear += .3; } else if (H > 25 && Math.random() < .5) tell(e, 'hero'); else if (s.clerk) tell(e, s.inn.kind === 'bar' ? 'bar' : e.model === 'waitress' ? 'waitress' : 'clerk'); else if (s.tool && /rake|hoe|broom|fork|axe|shovel/.test(s.tool) && Math.random() < .4) tell(e, 'work'); else tell(e, h < 11 && h > 4 ? 'morning' : h < 17.5 && h > 4 ? 'day' : h < 21 && h > 4 ? 'evening' : 'night'); if (!e.tool && e.st === 'live' && !busy && Math.random() < .4 && !s.grp) { e.do('wave'); e.at = clips.wave.d; } } if (pd < 1 && hypot(P.v.x, P.v.z) > 4 && !(e.bt > time.t)) { e.bt = time.t + 6; tell(e, 'bump'); e.fear += .1; } } else if (pd > 26) e.hi = 0;
  e.lt -= dt; e.look = e.lt > 0 && pd < 12 ? P.mid : null;
  if (e.st === 'fixed') { if (s.top && e.at < 0) { e.at = rand(7, 16); e.topOff = !e.topOff; } return; } // sits
  if (s.do === 'walk') { // along the sidewalk; stops now and then to look at a shop window
    const q = e.way, g = e.gait[0], sp = clips[g].s * e.body.m.hip.y * e.sc / clips[g].d * (.92 + .2 * e.spotK || 1); if (e.at > 0 && e.pause) { e.turn(e.pause, 3, dt); return; } e.pause = 0; const p = q.pts[q.i]; if (!p) { nextWay(q); return; } if (goTo(e, p[0], p[1], w, sp, 1.1)) { q.i++; if (q.e.r.c === 'main' && Math.random() < .11 && abs(p[1]) < 10) { e.pause = p[1] > 0 ? 1e-3 : PI; e.at = rand(4, 11); } if (q.i >= q.pts.length) nextWay(q); } if ((e.stuck = hypot(e.v.x, e.v.z) < .3 ? (e.stuck || 0) + dt : 0) > 3) { e.stuck = 0; q.i++; if (q.i >= q.pts.length) nextWay(q); } e.steer(w, dt); if (w.sp) e.turn(atan2(w.x, w.z), 5, dt); return; }
  if (s.do === 'tour') { const p = s.way[e.wi = e.wi || 0]; if (e.at > 0) { if (p[2] !== null && p[2] !== undefined) e.turn(p[2], 3, dt); return; } if (e.arr) { e.arr = 0; e.do(null); e.wi = (e.wi + 1) % s.way.length; return; } const sp = clips[e.gait[0]].s * e.body.m.hip.y * e.sc / clips[e.gait[0]].d; if (goTo(e, p[0], p[1], w, sp, .7) || (e.stuck = hypot(e.v.x, e.v.z) < .3 ? (e.stuck || 0) + dt : 0) > 6) { e.stuck = 0; e.arr = 1; e.at = p[4] * rand(.7, 1.4); e.do(p[3]); } e.steer(w, dt); if (w.sp) e.turn(atan2(w.x, w.z), 5, dt); return; }
  if (s.grp) { chat(e, s, dt); e.turn(s.yaw, 2, dt); }
  else { if (e.at <= 0 && e.over !== false || e.at <= 0 && clips[e.clip]?.k !== 'once') { e.ai = (e.ai + 1) % s.acts.length; const [n, lo, hi] = s.acts[e.ai]; e.do(n); e.at = lo ? rand(lo, hi) : clips[n].d; } else if (e.clip && clips[e.clip].k === 'once' && e.over) { e.do(null); e.at = min(e.at, .6); } if (!(e.lt > 0 && pd < 4 && !e.clip)) e.turn(s.yaw + (e.stay ? 0 : .35 * sin(e.id + floor(time.t / 17))), 1.6, dt); if (s.sad) e.body.fear = .35; }
  if (hypot(e.p.x - s.x, e.p.z - s.z) > 1.6 && !e.stay) { if (e.fear < .1) mode(e, 'home'); }
}
/** one speaks, the others look at them, sometimes laugh; then it is somebody else's turn */
function chat(e, s, dt) {
  const g = s.grp, n = g.who.length; if (g.who[0] === e) { g.t -= dt; if (g.t <= 0) { g.i = (g.i + 1) % max(1, n); g.t = rand(3, 7); if (!g.line || g.k >= g.line.length) { const S = g.chat || (Math.random() < .2 ? FARM : CHAT); g.line = S[Math.random() * S.length | 0]; g.k = 0; g.t += 3; g.wait = 1; } else { g.wait = 0; const q = g.who[g.i], tx = g.line[g.k++]; if (q && speak(q, tx, 0)) g.t = 1.6 + tx.length * .06; } } }
  const me = g.who[g.i] === e && n > 1; if (!(e.lt > 0)) e.look = me ? (g.who[(g.i + 1) % n]?.mid || null) : g.who[g.i] && g.who[g.i] !== e ? (e.eye ||= new V3()).copy(g.who[g.i].p).setY(g.who[g.i].p.y + g.who[g.i].h * .92) : null;
  if (me && g.on !== g.k * 9 + g.i) { g.on = g.k * 9 + g.i; const A = s.acts[Math.random() * s.acts.length | 0][0]; if (e.tool && !/up|tip/.test(e.tool.how)) return; e.do(A || 'talk'); } else if (!me && e.clip && !(e.clip === 'laugh' && !e.over)) e.do(Math.random() < .12 ? 'laugh' : null);
  if (me && !(e.sayT > 0) && !g.wait) e.body.talk = clips[e.clip] ? .6 : 0;
}
/** hits back with bare hands for a while */
function brave(e) { e.foe = true; e.fists = true; e.m = 'fight'; e.mt = 0; e.stance = A.guard; e.stanceU = false; e.do(null); tell(e, 'bold', 2); const T = 16 + Math.random() * 10; e.brain = (q, dt, w) => { q.mt += dt; q.body.fear = 0; if (q.mt > T && q.p.distanceTo(game.player.p) > 9 || q.p.distanceTo(game.player.p) > 34 || game.player.dead) { calmDown(q); return; } fight(q, dt, w); }; }
function calmDown(e) { e.foe = false; e.fists = false; e.stance = null; e.aimAt = null; e.act = null; if (e.st !== 'live') e.set('live', null); e.brain = live1; e.m = 'watch'; e.mt = 0; e.fear = .3; e.hurtBy = 0; if (e.k.gun && e.tool) { e.tool.dispose(); e.tool = null; } }
function draw(e) { if (e.foe || e.dead) return; if (e.st === 'fixed') getUp(e); e.give('g_revolver'); e.foe = true; e.m = 'law'; e.mt = 0; e.do(null); e.cool = 1.6; e.stance = PO.ready; e.stanceU = false; e.arms = () => { e.stance = PO.ready; }; tell(e, 'law', 2); e.brain = (q, dt, w) => { q.mt += dt; if (law.lvl <= 0 || game.player.dead) { calmDown(q); return; } fight(q, dt, w); }; }

// ---------- harm and the law ----------
function hurt(o, dmg) { const e = this, P = game.player; if (e.st === 'fixed') getUp(e); e.fear = max(e.fear, 1.4); e.hurtBy = 1; (e.wp ||= new V3()).copy(P.p); e.why = { k: 'power', who: P, p: P.p }; if (e.brain === live1) { tell(e, 'hurt', 2); if (e.k.gun) { crime(e.p, 1); draw(e); return; } if (e.tem === 'bold' && e.hp > 12) brave(e); else { mode(e, 'run'); escape(e); e.et = .9; } } if (!o?.by || o.by === P) crime(e.p, .5); }
function died(o) { const e = this; if (e.bad1) { game.onKill?.(Object.assign(e, { foe: true })); return; } e.gone0 = 1; if (e.spot.i >= 0) gone.set(e.spot, day.count); alarm(e.p, 30, 'body', .7, e, 2); if (o?.by && o.by !== game.player) return; game.honor = max(-100, (game.honor || 0) - 9); crime(e.p, 2); }
/** the player harmed somebody: whoever sees it tells the sheriff */
export function crime(p, k) { let seen = 0; for (const e of folk) if (!e.dead && e.p.distanceTo(p) < 55) seen++; if (!seen) return; const was = law.lvl; law.v = (law.v || 0) + k; law.lvl = law.v > 7 ? 3 : law.v > 2.4 ? 2 : 1; law.t = 38 + 16 * law.lvl; if (!was) say('Wanted', 'The sheriff is after you'); for (const e of folk) if (!e.dead && e.k.gun && !e.foe && e.p.distanceTo(game.player.p) < 75) draw(e); }
function tickLaw(dt) { if (law.lvl <= 0) return; const P = game.player; law.t -= dt; for (const e of folk) if (e.k.gun && !e.dead) { const d = e.p.distanceTo(P.p); if (!e.foe && d < 42) draw(e); if (e.foe && d < 30) law.t = max(law.t, 14); } if (law.t <= 0) { law.lvl = 0; law.v = 0; say('Lost them', 'Nobody is looking for you any more'); } }
export function tickFolk(dt, p) {
  if (!spots.length) return; const T = performance.now(); sT -= dt; scanT -= dt; for (let i = events.length; i--;) if ((events[i].t -= dt) < 0) events.splice(i, 1);
  if (fresh > 0) { for (let i = 0; i < 8 && fresh > 0; i++) { fresh--; stream(p); } if (!fresh) for (const e of folk) e.fear = 0; } else if (sT < 0) { sT = .12; stream(p); } if (scanT < 0) { scan(.25); scanT = .25; } tickLaw(dt); folkInfo.n = folk.size; folkInfo.ms = performance.now() - T;
}
