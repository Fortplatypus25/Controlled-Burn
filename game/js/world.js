// Loose things and wreckage. Trash cans, crates, mailboxes, cones and chairs stand still until something hits them; then the physics engine takes over.
// Wood burns through and falls apart, tanks of gas blow up. Far behind the player everything is quietly put back where it stood.
import { hypot } from './num.js';
import * as THREE from 'three'; import * as CANNON from 'cannon-es';
import { scene, V3, rand, clamp, time } from './core.js';
import { fx, light, scorch, groundFire } from './fx.js'; import { sfx } from './audio.js'; import { game } from './state.js';
import { moveInst, burnInst } from './kit.js'; import { world } from './place.js'; import { stir } from './leaves.js'; import { scare } from './birds.js'; import { pushStems } from './plants.js';
import { phys, G, heightAt, groundAt, addSolid, delSolid, moveSolid, boxSolid, streamBodies, raycast } from './land.js';
const { sin, cos, abs, max, min } = Math, UP = new V3(0, 1, 0);
// ---------- what things are made of: kilograms, how much they take, stuff, and how hard they must be hit to come loose (change of speed in m/s) ----------
const FUEL = { wood: 1, straw: 1.6, plast: .7, cloth: .8, rubber: 1.6, veg: .1 }, K = (kg, hp, stuff, hold = 0) => ({ kg, hp, stuff, hold, fuel: FUEL[stuff] || 0 });
const KINDS = { s_bin: K(9, 60, 'metal'), s_bin_old: K(9, 60, 'metal'), crates: K(34, 24, 'wood'), barrel: K(22, 34, 'metal'), pallets: K(46, 34, 'wood'), tyres: K(38, 99, 'rubber'), lawnchairs: K(6, 16, 'plast'), bbq: K(18, 40, 'metal'), barrow: K(16, 60, 'metal'), cart: K(18, 60, 'metal'), newsbox: K(28, 60, 'metal', 2),
  doghouse: K(28, 26, 'wood'), bike: K(13, 60, 'metal'), s_picnic: K(48, 44, 'wood'), bench: K(60, 60, 'wood', 3), mailbox: K(10, 22, 'wood', 2.5), mailbox2: K(12, 30, 'metal', 2.5), mailboxes: K(40, 40, 'wood', 3), stopsign: K(16, 90, 'metal', 5), parkmeter: K(24, 90, 'metal', 6), speakerpost: K(14, 60, 'metal', 4),
  streetlamp: K(150, 300, 'metal', 9), yardlamp: K(160, 90, 'wood', 9), phonebooth: K(140, 70, 'glass', 6), s_hydrant: K(120, 200, 'metal', 10), propane: K(160, 46, 'metal', 5), gaspump: K(170, 70, 'metal', 8), icebox: K(180, 120, 'metal', 4), vending: K(240, 120, 'metal', 5), payair: K(40, 80, 'metal', 5), dumpster: K(420, 400, 'metal', 2),
  dish: K(60, 60, 'metal', 6), swingset: K(60, 90, 'metal', 5), hoop: K(70, 90, 'metal', 7), tent: K(8, 14, 'cloth', 3), chopblock: K(40, 70, 'wood'), woodpile: K(160, 60, 'wood', 3), haywagon: K(420, 90, 'wood', 4), rowboat: K(70, 50, 'wood'), trough: K(60, 90, 'metal'), handpump: K(30, 90, 'metal', 6), birdbath: K(50, 30, 'stone', 1),
  scarecrow: K(9, 14, 'cloth', 2), deerstand: K(120, 70, 'wood', 6), lumber: K(320, 90, 'wood', 5), logs: K(600, 160, 'wood', 6), bale: K(210, 120, 'straw', 1.2), conesign: K(4, 60, 'plast'), cones: K(4, 60, 'plast'), pumpkins: K(12, 9, 'veg'), patio: K(20, 24, 'plast'), clothesline: K(40, 60, 'metal', 5), tyreswing: null, lostdog: null,
  grave: K(180, 200, 'stone', 5), graveb: K(180, 200, 'stone', 5), gravec: K(180, 200, 'stone', 5), grave2: K(220, 200, 'stone', 5), grave3: K(260, 200, 'stone', 5), porchthings: K(12, 24, 'plast'), bootsrack: K(6, 20, 'cloth'), oldcamp: null, junk: K(90, 90, 'metal', 1), backstop: null,
  s_sofa: K(46, 40, 'cloth'), s_tv: K(22, 18, 'glass'), s_chair_w: K(6, 18, 'wood'), s_armchair: K(30, 30, 'cloth'), s_table_long: K(26, 34, 'wood'), s_carton: K(4, 10, 'plast'), s_suitcase: K(6, 20, 'cloth'), s_basket: K(2, 10, 'wood'), s_bucket: K(2, 60, 'metal'), s_toolbox: K(9, 80, 'metal'), s_toolcart: K(40, 80, 'metal'), s_jerry: K(16, 16, 'metal'), s_drum: K(24, 60, 'metal'), s_drum_red: K(26, 26, 'metal'),
  s_barrier: K(30, 60, 'plast'), s_chest2: K(30, 34, 'wood'), s_cement: K(25, 30, 'stone'), s_tub: K(20, 90, 'metal'), s_boombox: K(5, 16, 'plast'), s_milkcrate: K(2, 30, 'plast'), s_planter: K(26, 26, 'stone'), s_gasbottle: K(28, 28, 'metal'), s_aircon: K(34, 60, 'metal', 1), s_plastchair: K(4, 20, 'plast'), s_guitar: K(2, 8, 'wood'), s_ladder: K(9, 60, 'metal'), s_football: K(.6, 99, 'rubber'), s_waterer: K(12, 60, 'metal') };
const SIGNS = /^(r_|y_|danger|campsign|vista)/, BOOM = { s_drum_red: .7, s_gasbottle: .55, s_jerry: .4 }, ROUND = /^(s_bin|barrel|s_drum|s_gasbottle|tyres|s_bucket|chopblock|bale|s_football)/;
const HV = new V3(); const kindOf = n => KINDS[n] !== undefined ? KINDS[n] : SIGNS.test(n) ? K(9, 40, n[0] === 'y' ? 'wood' : 'metal', 3) : null;
// ---------- every loose thing has a small record; only those near the player are looked at ----------
export const props = [], all = []; const cells = new Map(), key = (x, z) => ((z + 2048) >> 4) * 256 + ((x + 2048) >> 4); let beat = 0;
const _m = new THREE.Matrix4(), _n = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new V3(), _s = new V3(), _v = new V3(), _u = new V3();
function record(it) {
  const k = kindOf(it.name); if (!k || it.p) return it.p || null; const b = it.m.bb, s = it.s;
  const p = { it, k, kind: k.stuff === 'wood' ? 'crate' : 'barrel', s: clamp(max(b[3] - b[0], b[4] - b[1], b[5] - b[2]) * s * .8, .35, 2.4), home: it.M.clone(), c: new V3((b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2), e: new V3((b[3] - b[0]) / 2 * s, (b[4] - b[1]) / 2 * s, (b[5] - b[2]) / 2 * s),
    m: { position: new V3(), quaternion: new THREE.Quaternion() }, b: null, hp: k.hp, heat: 0, burn: 0, lit: false, dead: false, moved: false, em: 0, boom: it.m.info.boom || BOOM[it.name] || 0 };
  it.M.decompose(_p, p.m.quaternion, _s); p.m.position.copy(p.c).applyMatrix4(it.M); it.p = p; all.push(p); cell(p); for (const o of it.solids) touchable(p, o); return p;
}
/** other modules may bring their own things (vehicles, animals): p needs m.position, k, s */
export const addThing = p => { all.push(p); cell(p); }, cellOf = p => cell(p), dropThing = p => { const i = all.indexOf(p); if (i >= 0) all.splice(i, 1); const l = cells.get(p.key), j = l ? l.indexOf(p) : -1; if (j >= 0) l.splice(j, 1); const n = props.indexOf(p); if (n >= 0) props.splice(n, 1); };
/** the point of a thing that is nearest to v */
export const nearOf = (p, v, out) => p.near ? p.near(v, out) : out.copy(p.m.position);
function cell(p) { const k = key(p.m.position.x, p.m.position.z); if (p.key === k) return; if (p.key !== undefined) { const l = cells.get(p.key), i = l.indexOf(p); if (i >= 0) l.splice(i, 1); } let l = cells.get(k); if (!l) cells.set(k, l = []); l.push(p); p.key = k; }
/** walking into light things pushes them over */
function touchable(p, o) { o.touch = (c, v) => { if (p.k.hold > v || p.k.kg > 60 || v < 2.2) return; wake(p); const d = _v.copy(p.m.position).sub(c.p).setY(0).normalize(); p.b.velocity.x += d.x * v * .7; p.b.velocity.z += d.z * v * .7; p.b.velocity.y += v * .16; sfx.knock(p.kind, p.m.position, v / 16); }; }
export function initProps() { for (const it of world.props) record(it); }
/** loose things within r metres */
export function nearProps(x, z, r, out = []) {
  out.length = 0; const a = (x - r + 2048) >> 4, b = (x + r + 2048) >> 4, c = (z - r + 2048) >> 4, d = (z + r + 2048) >> 4;
  for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) { const l = cells.get(j * 256 + i); if (l) for (const p of l) if (!p.dead && hypot(p.m.position.x - x, p.m.position.z - z) < r + p.s) out.push(p); } return out;
}
const awake = new Set(), burning = new Set(), restless = new Set();
/** hands a thing over to the physics engine */
export function wake(p) {
  if (p.car || p.beast) return null;
  if (p.b) { p.b.wakeUp(); return p.b; } if (p.dead) return null; const { it, k, e } = p; for (const o of it.solids) delSolid(o); if (p.box) delSolid(p.box); p.moved = true; restless.add(p);
  if (awake.size > 44) { let far = null, fd = 0; for (const q of awake) { const d = q.m.position.distanceToSquared(game.player.p); if (d > fd) { fd = d; far = q; } } if (far) rest(far); }
  const b = p.b = new CANNON.Body({ mass: k.kg, collisionFilterGroup: G.PROP, collisionFilterMask: G.STATIC | G.PROP | G.RAG | G.CAR, linearDamping: .06, angularDamping: .18, allowSleep: true, sleepSpeedLimit: .35, sleepTimeLimit: .7 });
  if (it.name === 'bale') { const q = new CANNON.Quaternion(); q.setFromEuler(0, 0, Math.PI / 2); b.addShape(new CANNON.Cylinder(e.y, e.y, e.x * 2, 12), new CANNON.Vec3(), q); }
  else if (ROUND.test(it.name)) b.addShape(new CANNON.Cylinder(min(e.x, e.z), min(e.x, e.z), e.y * 2, 9)); else b.addShape(new CANNON.Box(new CANNON.Vec3(max(e.x, .03), max(e.y, .03), max(e.z, .03))));
  b.position.copy(p.m.position); b.quaternion.copy(p.m.quaternion); b.p = p; phys.addBody(b);
  b.addEventListener('collide', ev => { const v = abs(ev.contact.getImpactVelocityAlongNormal()); if (v > 2.4 && time.t - (p.kn || 0) > .12) { p.kn = time.t; sfx.knock(p.kind, p.m.position, v / 14); } if (v > 9) p.later = max(p.later || 0, v * 1.7); });
  p.box = addSolid(boxSolid(p.m.position.x, p.m.position.y - e.y, p.m.position.z, max(e.x, .06), p.m.position.y + e.y, max(e.z, .06), 0, { prop: p, touch: (c, v) => { wake(p); _v.copy(p.m.position).sub(c.p).setY(0).normalize(); const f = min(1, 26 / k.kg) * max(v, .6) * .55; p.b.velocity.x += _v.x * f; p.b.velocity.z += _v.z * f; } }));
  awake.add(p); if (it.m.lights.length) it.dark = true; return b;
}
/** the thing lies still again: from now on it costs nothing */
function rest(p) { if (!p.b) return; phys.removeBody(p.b); p.b = null; awake.delete(p); }
function sync(p) {
  const { it, b } = p; p.m.position.copy(b.position); p.m.quaternion.copy(b.quaternion); _m.compose(p.m.position, p.m.quaternion, _s.setScalar(it.s)); _m.multiply(_n.makeTranslation(-p.c.x, -p.c.y, -p.c.z)); moveInst(it, _m); cell(p);
  if (b.aabbNeedsUpdate) b.updateAABB(); const l = b.aabb.lowerBound, u = b.aabb.upperBound, o = p.box; o.hx = max(.05, (u.x - l.x) / 2 - .02); o.hz = max(.05, (u.z - l.z) / 2 - .02); o.y0 = l.y; o.y1 = u.y; moveSolid(o, p.m.position.x, p.m.position.z);
}
const HID = new THREE.Matrix4().makeScale(1e-3, 1e-3, 1e-3);
function hide(p) { rest(p); if (p.box) { delSolid(p.box); p.box = null; } for (const o of p.it.solids) delSolid(o); HID.setPosition(p.m.position.x, -900, p.m.position.z); moveInst(p.it, HID); burning.delete(p); p.dead = true; restless.add(p); p.it.dark = true; }
/** back to where it stood at the beginning */
export function putBack(p) {
  rest(p); if (p.box) { delSolid(p.box); p.box = null; } moveInst(p.it, p.home); burnInst(p.it, 0, 0, 0, 0, 0, 0); p.it.M.decompose(_p, p.m.quaternion, _s); p.m.position.copy(p.c).applyMatrix4(p.it.M); cell(p);
  if (p.moved || p.dead) for (const o of p.it.solids) { delSolid(o); addSolid(o); } p.hp = p.k.hp; p.heat = p.burn = 0; p.lit = p.dead = p.moved = false; p.it.dark = false; burning.delete(p); restless.delete(p);
}
export function resetProps() { for (const p of [...restless]) putBack(p); }
const HOT = [], kindle = p => { if (p.car || p.beast) return hooks.warm?.(p); if (!p.lit && (p.k.fuel || p.boom)) { burning.add(p); restless.add(p); } };
export const hooks = { blast: null, heat: null, pump: null, car: null, warm: null, near: (x, z, r, out) => nearProps(x, z, r, out) };
/** heat for loose things and vehicles within r metres */
export function warmThings(p, r, amt) { for (const o of nearProps(p.x, p.z, r, HOT)) { const d = nearOf(o, p, HV).distanceTo(p); if (d < r + (o.near ? 0 : o.s)) { o.heat += amt * (1 - clamp(d / (r + o.s)) * .6); kindle(o); } } }
/** the same, and grass, trees and houses through the hook */
export function heatProps(p, r, amt) { warmThings(p, r, amt); hooks.heat?.(p, r, amt); }
/** imp: change of speed in m/s for something of 15 kg */
export function hurtProp(p, dmg, imp, at, blast) {
  if (p.dead) return; if (p.car) return hooks.car?.(p, dmg, imp, at, blast); if (imp) { const l = imp.length(), k = clamp(15 / p.k.kg, .05, 1.25); if (l > p.k.hold && l * k > .25) { const b = wake(p); if (b) { b.velocity.x += imp.x * k; b.velocity.y += imp.y * k; b.velocity.z += imp.z * k; b.angularVelocity.x += rand(-4, 4) * k; b.angularVelocity.y += rand(-3, 3) * k; b.angularVelocity.z += rand(-4, 4) * k; } } }
  const st = p.k.stuff; p.hp -= dmg; if (p.heat > 0) kindle(p); if (p.hp <= 0) { if (p.boom) explodeProp(p); else if (st === 'metal' || st === 'rubber') p.hp = p.k.hp * .5; else breakProp(p); }
}
function explodeProp(p) { if (p.dead) return; const c = p.m.position.clone(), w = p.boom; hide(p); explode(c, w, p.k.kg > 100 ? 1 : 0); chunks(c, 5 + w * 6 | 0, 'metal', .6, 8 + w * 4); if (p.it.name === 'gaspump') hooks.pump?.(p, c); }
const BITSOF = { straw: 'straw', glass: 'glass', stone: 'stone', veg: 'veg', plast: 'scrap', cloth: 'scrap' };
function breakProp(p) {
  if (p.dead) return; const c = p.m.position.clone(), hot = p.lit, s = p.s, kind = BITSOF[p.k.stuff] || 'wood'; hide(p); if (kind === 'wood') sfx.crack(c); else sfx.knock('barrel', c, .5); chunks(c, clamp(4 + s * 6, 5, 14) | 0, kind, hot ? .5 : p.burn, 3.6, s);
  if (hot) { fx.sparks(c, 24, 5); fx.embers(c, .5, 12, 3); fx.puff(c, UP, 1.5); _p.copy(c).setY(groundAt(c.x, c.z, c.y)); groundFire(_p, .8, 5); hooks.heat?.(_p, 1.6, 1); } fx.smoke(c, null, 1.1, 1.4, .25);
}
/** Everything that blows up: gas tanks, pumps, drums, cars. w = 1 is a farm's propane tank. big adds the fireball that rolls into the sky */
export function explode(c, w = 1, big = 0, who = null) {
  const r = 2.2 + w * 1.7, g = groundAt(c.x, c.z, c.y + .5); fx.explosion(c, r);
  if (big) { fx.explosion(_u.copy(c).setY(c.y + r * .7), r * .8); for (let i = 0; i < 10 * w; i++) fx.puff(_p.set(c.x + rand(-1, 1) * r * .5, c.y + rand(0, 1) * r, c.z + rand(-1, 1) * r * .5), _v.set(rand(-2, 2), rand(5, 12) * w, rand(-2, 2)), rand(1.6, 3) * w, rand(1, 1.8), 1.1); }
  _p.set(c.x, g, c.z); scorch(_p, UP, r * 2.4); sfx.boom(c, .75 + w * .35); sfx.burstBarrel(c); light(c, 60 * w, 16 + w * 12, .7);
  for (let i = 0; i < 3 + w * 4; i++) { const a = rand(6.28), q = rand(.5, r * 1.3), x = c.x + cos(a) * q, z = c.z + sin(a) * q; _p.set(x, groundAt(x, z, c.y + .3), z); groundFire(_p, rand(.6, 1.2), rand(4, 9)); }
  shock(c, r * 2, w); hooks.heat?.(c, r * 1.5, 2.2); const at = c.clone(); game.later(.06, () => hooks.blast?.(at, r * 2.1 + w, 46 + w * 40, 12 + w * 5, who));
}
/** what a pressure wave does to the living world: leaves fly, grass bends, birds leave */
export function shock(c, r, w = 1) { stir(c, r * 1.7, 9 + w * 4); scare(c, 70 + w * 60); pushStems(c, r * 1.5, 1.4); }
// ---------- splinters, sheet metal, glass, straw: light enough to need no physics engine ----------
const NB = 90, BITS = {}, bits = []; const jag = (g, a) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + sin(p.getX(i) * 91 + p.getY(i) * 57 + p.getZ(i) * 33) * .5 * a[0], p.getY(i) + sin(p.getX(i) * 71 + p.getZ(i) * 47 + 1) * .5 * a[1], p.getZ(i) + sin(p.getY(i) * 39 + p.getX(i) * 83 + 2) * .5 * a[2]); g.computeVertexNormals(); return g; };
function makeBits() {
  const box = (x, y, z, n = 1) => new THREE.BoxGeometry(x, y, z, 1, n, 1), M = (c, r, m, o = {}) => new THREE.MeshStandardMaterial({ color: new THREE.Color(...c), roughness: r, metalness: m, ...o }), two = { side: THREE.DoubleSide };
  const S = { wood: [jag(box(.13, .8, .035, 3), [.05, .10, .015]), M([.30, .19, .10], .82, 0)], metal: [jag(new THREE.PlaneGeometry(.34, .30, 3, 3), [.03, .03, .16]), M([.42, .42, .42], .42, .9, two)], glass: [jag(new THREE.CircleGeometry(.07, 3), [.05, .05, .01]), M([.55, .66, .62], .06, 0, { ...two, transparent: true, opacity: .55 })], stone: [jag(new THREE.IcosahedronGeometry(.13, 1), [.05, .05, .05]), M([.40, .37, .33], .95, 0)],
    straw: [jag(box(.30, .06, .16, 2), [.08, .03, .05]), M([.55, .42, .18], .95, 0)], veg: [jag(new THREE.IcosahedronGeometry(.08, 1), [.06, .05, .05]), M([.78, .26, .03], .6, 0)], scrap: [jag(new THREE.PlaneGeometry(.24, .2, 2, 2), [.05, .05, .08]), M([.34, .33, .31], .7, 0, two)], brick: [jag(box(.2, .065, .1, 1), [.02, .012, .02]), M([.30, .105, .065], .92, 0)] };
  for (const k in S) { const m = new THREE.InstancedMesh(S[k][0], S[k][1], NB); m.count = 0; m.castShadow = k !== 'glass'; m.receiveShadow = true; m.frustumCulled = false; m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(NB * 3).fill(1), 3); scene.add(m); BITS[k] = m; }
}
/** pieces that fly off. burn 0..1: how charred they are and whether they still flame */
export function chunks(c, n, kind = 'wood', burn = 0, speed = 5, s = 1, col = null) {
  if (!BITS.wood) makeBits(); if (!BITS[kind]) kind = 'wood'; const spread = min(s, 1.5) * .45;
  for (let i = 0; i < n; i++) { if (bits.length > 260) bits.shift(); bits.push({ kind, p: new V3(c.x + rand(-1, 1) * spread, c.y + rand(-.4, .6) * spread, c.z + rand(-1, 1) * spread), v: new V3(rand(-1, 1) * speed, rand(.3, 1.3) * speed, rand(-1, 1) * speed), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(rand(6), rand(6), rand(6))), w: new V3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize(), wv: rand(4, 14), s: rand(.55, 1.25) * clamp(s, .6, 1.4), sy: rand(.6, 1.3), age: 0, life: rand(9, 18), burn, col, still: false }); }
}
const FLOAT = { scrap: 1.6, straw: 1.6 }, FLAT = { wood: 1, metal: 1, glass: 1, scrap: 1 };
function tickBits(dt) {
  if (!BITS.wood) return; for (const k in BITS) BITS[k].n = 0;
  for (let i = bits.length; i--;) { const b = bits[i]; b.age += dt; if (b.age > b.life) { bits.splice(i, 1); continue; }
    if (!b.still) { b.v.y -= 17 * dt; b.v.multiplyScalar(Math.exp(-(FLOAT[b.kind] || .12) * dt)); b.p.addScaledVector(b.v, dt); _q.setFromAxisAngle(b.w, b.wv * dt); b.q.premultiply(_q); const g = groundAt(b.p.x, b.p.z, b.p.y + .2, 0) + .03;
      if (b.p.y < g && b.v.y < 0) { b.p.y = g; b.v.y *= -.32; b.v.x *= .55; b.v.z *= .55; b.wv *= .5; if (abs(b.v.y) < .7) { b.still = true; if (FLAT[b.kind]) { _u.set(0, 0, 1).applyQuaternion(b.q); _q.setFromUnitVectors(_u, UP); b.q.premultiply(_q); } } } }
    if (b.burn > .3 && b.kind !== 'metal' && Math.random() < dt * 5 * (1 - b.age / b.life)) fx.flame(b.p, _u.set(0, .5, 0), rand(.25, .55), .45); const m = BITS[b.kind]; if (m.n >= NB) continue; const f = clamp((b.life - b.age) * 1.2) * b.s; _m.compose(b.p, b.q, _s.set(f, f * b.sy, f)); m.setMatrixAt(m.n, _m);
    const d = 1 - clamp(b.burn + (b.burn > .3 ? b.age / b.life * .6 : 0)) * .93, C = b.col; m.instanceColor.setXYZ(m.n++, d * (C ? C[0] : 1), d * (C ? C[1] : 1), d * (C ? C[2] : 1)); }
  for (const k in BITS) { const m = BITS[k]; m.count = m.n; m.visible = m.n > 0; if (m.n) { m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; } }
}
// ---------- once per frame ----------
const NEAR = [];
export function tickWorld(dt) {
  streamBodies(); phys.step(1 / 60, dt, 3); beat++; const P = game.player.p;
  if (beat % 8 === 1) { nearProps(P.x, P.z, 24, NEAR); props.length = 0; props.push(...NEAR); for (const l of [awake, burning]) for (const p of l) if (!props.includes(p)) props.push(p); }
  for (const p of awake) { const b = p.b; if (p.later) { const v = p.later; p.later = 0; hurtProp(p, v, null); if (p.dead) continue; } if (b.sleepState === 2) { p.idle = (p.idle || 0) + dt; if (p.idle > 1.5) rest(p); continue; } p.idle = 0; sync(p); if (p.m.position.y < heightAt(p.m.position.x, p.m.position.z) - 6) hide(p); }
  for (const p of burning) { if (p.dead) { burning.delete(p); continue; } const c = p.m.position, b = p.it.m.bb;
    if (!p.lit) { p.heat = max(0, p.heat - dt * .1); if (p.heat <= 1) { if (p.heat <= 0) burning.delete(p); continue; } p.lit = true; sfx.ignite(c); }
    p.burn += dt / (p.boom ? 3.4 : (p.k.stuff === 'straw' ? 46 : 13) + p.k.kg * .05); const k = clamp(p.burn * 6 + .25) * clamp((1.25 - p.burn) * 2.5); burnInst(p.it, p.c.x, b[1], p.c.z, clamp(p.burn * 2.6) * hypot(b[3] - b[0], b[4] - b[1], b[5] - b[2]) * 1.1, k, 0);
    if (hypot(c.x - P.x, c.z - P.z) < 90) { p.em += dt * 15 * k * clamp(p.s, .5, 1.6); while (p.em > 1) { p.em--; _p.set(rand(-1, 1) * p.e.x, rand(-.4, 1) * p.e.y, rand(-1, 1) * p.e.z).applyQuaternion(p.m.quaternion).add(c); fx.flame(_p, _u.set(0, rand(.4, 1.2), 0), rand(.7, 1.4) * clamp(p.s, .6, 1.5), .6, 1.05); if (Math.random() < .14) fx.smoke(_p.setY(_p.y + .9), _u.set(0, 1.6, 0), 1.1, 3, p.k.stuff === 'rubber' ? .7 : .4, .5, .5); if (Math.random() < .2) fx.embers(c, .5, 1, 4); } }
    light(_p.copy(c).setY(c.y + .9), 10 * k * clamp(p.s, .6, 1.6), 12); if (beat % 12 === 0) { hooks.heat?.(c, 1 + p.s * .7, .5 * k); for (const o of nearProps(c.x, c.z, 1.6 + p.s, HOT)) if (o !== p && !o.lit) { o.heat += .16 * k; kindle(o); } }
    if (p.burn > 1) { if (p.boom) explodeProp(p); else breakProp(p); } }
  if (beat % 90 === 0) for (const p of restless) { const h = p.home.elements; if (hypot(h[12] - P.x, h[14] - P.z) > 230 && (p.dead || hypot(p.m.position.x - P.x, p.m.position.z - P.z) > 230)) { putBack(p); break; } }
  tickBits(dt);
}
/** what is still burning near a place, for the player to breathe in and for the sound */
export const lit = burning; export const worldInfo = () => ({ all: all.length, near: props.length, awake: awake.size, burning: burning.size, bits: bits.length, moved: restless.size, bodies: phys.bodies.length });
export { raycast, groundAt, heightAt, phys, G }; export { moveCapsule, solids } from './land.js';
