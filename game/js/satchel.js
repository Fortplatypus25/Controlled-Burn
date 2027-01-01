// The satchel: the leather panel with everything he carries, the thing in his hand, eating, drinking and striking matches, the counters of the shops, and searching those who lie on the ground.
import { hypot } from './num.js';
import * as THREE from 'three';
import { V3, clamp, damp, lerp, rand, angDiff, time } from './core.js'; import { inp, label } from './input.js'; import { sfx } from './audio.js'; import { fx, light } from './fx.js'; import { game } from './state.js';
import { ITEMS, STOCK, bag, count, give, take, earn, spend, note, money } from './purse.js'; import { Tool } from './person.js'; import { grasp, joint } from './limbs.js'; import { clips, copyPose, mkPose } from './anim.js'; import { offer } from './offers.js'; import { world } from './place.js'; import { folk, law, active } from './folk.js'; import { tell } from './talk.js'; import { moveCapsule } from './land.js';
const { min, max, sin, cos, atan2, PI } = Math, Q = THREE.Quaternion, a = new V3(), b = new V3(), c = new V3(), d = new V3(), e1 = new V3(), M = new V3(), S1 = new V3(), W = new V3(), H = new V3(), Z = new V3(), E = new V3(), qa = new Q(), qb = new Q(), X = new V3(1, 0, 0), smooth = x => { x = clamp(x); return x * x * (3 - 2 * x); };
const ORDER = ['matches', 'bar', 'taffy', 'apple', 'jerky', 'bread', 'can', 'donut', 'soda', 'coffee', 'beer', 'band', 'meds'], VERB = { eat: 'Eat', drink: 'Drink', strike: 'Strike', wrap: 'Put on' };
const TITLE = { gas: "Red's Gas & Goods", drug: "Pickett's Drugs", hard: 'Sorchville Hardware', grocery: 'Goodway Market', diner: "Mae's Diner", bar: 'The Rusty Spur', bakery: 'Sunrise Bakery', stop: 'Route 9 Truck Stop' };

// ---------- what he does with a thing in his hand ----------
/** d: how long, at: when a part of it takes effect */
const USE = { eat: { d: 1.55, at: [.46, .96] }, drink: { d: 1.95, at: [.55, .92, 1.28] }, strike: { d: 1.35, at: [.62, .78, .94] }, wrap: { d: 1.9, at: [.7, 1.45] } };
const sv = Array.from({ length: 8 }, () => new Q());
/** puts the wrist of arm i (0 left, 1 right) at W with the fingers along H and the thumb along Z, all given in the direction of the chest from the point o */
export function arm(g, P, i, o, w, h, z, e) { const q = P.q[3]; grasp(g, P, i, W.set(...w).applyQuaternion(q).add(o), E.set(...e).applyQuaternion(q), H.set(...h).applyQuaternion(q), Z.set(...z).applyQuaternion(q)); }
export const carry = {
  /** takes something out of the satchel and keeps it in the hand; nothing puts it away */
  holdItem(id) { bag.held = id && count(id) ? id : null; if (id) sfx.rustle?.(); },
  /** eats, drinks, strikes or puts on what he holds, or id */
  useItem(id = bag.held) {
    if (!id || !count(id) || this.eat || this.dead) return false; const T = ITEMS[id]; bag.held = id;
    if (this.car) { take(id); this.mend = (this.mend || 0) + (T.hp || 0); this.stoke = (this.stoke || 0) + (T.heat || 0); (T.how === 'drink' ? sfx.gulp : T.how === 'strike' ? sfx.match : sfx.bite)?.(this); return true; }
    if (this.st !== 'move' || this.flaming || this.aiming || this.draining || this.act) return false; this.eat = { id, how: T.how, t: 0, n: 0, U: USE[T.how] }; if (T.how === 'drink') sfx.can?.(this); else sfx.rustle?.(this); return true;
  },
  /** once a frame: the effects, and whether the thing is to be seen */
  /** what he ate or struck does not work all at once */
  digest(dt) { if (this.mend > 0) { const q = min(this.mend, dt * 48); this.mend -= q; this.hp = min(this.maxHp, this.hp + q); } if (this.stoke > 0) { const q = min(this.stoke, dt * 70); this.stoke -= q; this.heat = min(100, this.heat + q); } },
  tickItem(dt, fight) {
    
    const u = this.eat, ok = !this.car && !this.rag && !this.dead && this.st === 'move' && !this.act && !this.flaming && !this.aiming && !(this.charge > .1) && !this.draining && !this.fly && this.gone < .1;
    if (u) { u.t += dt; if (!ok) this.eat = null; else { while (u.n < u.U.at.length && u.t > u.U.at[u.n]) { if (!u.n++) { take(u.id); bag.held ||= count(u.id) ? u.id : null; } const T = ITEMS[u.id], f = 1 / u.U.at.length; this.mend = (this.mend || 0) + (T.hp || 0) * f; this.stoke = (this.stoke || 0) + (T.heat || 0) * f; this.partOf(u); } if (u.t > u.U.d) { this.eat = null; if (count(u.id)) bag.held = u.id; } } }
    if (u?.how === 'strike' && this.eat) { const t = u.t; if (t > .40 && !u.lit) { u.lit = 1; sfx.match?.(this); } if (t > .44 && t < 1.15) { this.hand(0, a); fx.flame(a, b.set(rand(-.3, .3), rand(.5, 1.2), rand(-.3, .3)).add(this.v), rand(.18, .34), .3, 1.3); if (Math.random() < dt * 30) fx.sparks(a, 2, 1.5); light(a, 7, 6); if (t > .62) { c.copy(this.mid).setY(this.p.y + 1.35); for (let i = 0; i < 2; i++) { b.copy(c).sub(a).multiplyScalar(rand(2.4, 4)).add(this.v); fx.puff(a, b, rand(.16, .3), .26, 1.2); } } } }
    const id = this.eat ? u.id : bag.held, want = id && ok && (!fight || this.eat) ? id : null; if (want !== this.itemId) { this.item?.dispose(); this.item = null; this.itemId = want; if (want) this.item = new Tool(ITEMS[want].m, true); }
    this.itemW = damp(this.itemW || 0, want ? this.eat ? 1 : 1 - smooth((this.run || 0) * 1.6) : 0, 9, dt); const near = this.eat ? smooth(u.t / .36) * smooth((u.U.d - u.t) / .34) : 0; this.itemUp = near;
  },
  partOf(u) { if (u.how === 'eat') { sfx.bite?.(this); } else if (u.how === 'drink') sfx.gulp?.(this); else if (u.how === 'wrap') sfx.rustle?.(this); else sfx.ember?.(this.p); },
  /** the arms: a thing is held beside the belly, goes to the mouth, or is worked on with both hands */
  armItem(P) {
    const w = this.itemW || 0, k = this.itemUp || 0, g = this.rig.geo; if (w < .01 && k < .01) return; for (let i = 0; i < 8; i++) sv[i].copy(P.q[6 + i]); const u = this.eat, how = u?.how; joint(g, P, 11, S1);
    arm(g, P, 1, S1, [-.02, -.405, .215], [.16, -.22, 1], [.10, 1, .12], [-.35, -.9, -.5]); // beside the belly, the thumb on top
    if (k > 0) { for (let i = 0; i < 4; i++) sv[4 + i].slerp(P.q[10 + i], w), P.q[10 + i].copy(sv[4 + i]); const q = [0, 1, 2, 3].map(i => sv[4 + i].clone());
      if (how === 'eat' || how === 'drink') { const dr = how === 'drink', t = u.t, tip = dr ? smooth((t - .42) / .7) * smooth((u.U.d - t) / .4) : 0, dip = dr ? 0 : max(0, sin((t - .46) / .5 * 2 * PI)) * .05 * smooth((t - .46) / .1); if (dr) { qa.setFromAxisAngle(X, -.30 * tip * k); P.q[5].multiply(qa); qa.setFromAxisAngle(X, -.12 * tip * k); P.q[4].multiply(qa); } else { qa.setFromAxisAngle(X, .07 * k * sin(t * 9)); P.q[5].multiply(qa); }
        joint(g, P, 5, M); M.add(c.set(0, .038, .112).applyQuaternion(P.q[5])); const s = dr ? lerp(.62, -.12, tip) : .30, z = [.06, s, -Math.sqrt(1 - s * s)], h = [.20, -z[2], z[1]]; // the thing points at the mouth
        arm(g, P, 1, M, [-.045 - h[0] * .09, -.022 - h[1] * .085 - dip, .066 - h[2] * .085 + dip * .6], h, z, [-.62, -.85, .1]); }
      else if (how === 'strike') { const t = u.t, sw = smooth((t - .26) / .16), up = smooth((t - .5) / .3); joint(g, P, 4, M); arm(g, P, 1, M, [-.125, -.30 + up * .03, .285], [.62, .12, .78], [.05, 1, .1], [-.7, -.8, -.1]); arm(g, P, 0, M, [.10 - sw * .02 + (1 - sw) * -.055, -.265 + sw * .07 + up * .03, .30 + sw * .02], [-.62, .22 + up * .5, .75], [-.05, 1, -.3 * up], [.7, -.8, -.1]); }
      else { const t = u.t, r = clamp((t - .3) / 1.2) * 4 * PI; joint(g, P, 4, M); arm(g, P, 0, M, [.135, -.30, .285], [-.95, .05, .30], [.05, .6, .8], [.8, -.7, -.1]); arm(g, P, 1, M, [-.075 + r * .004, -.285 + sin(r) * .062, .305 + cos(r) * .062], [.80, -.15 + cos(r) * .3, .45], [.1, .9, .2], [-.75, -.7, .1]); }
      for (let i = 0; i < 4; i++) P.q[10 + i].copy(q[i].slerp(P.q[10 + i], k)); if (how === 'strike' || how === 'wrap') for (let i = 0; i < 4; i++) P.q[6 + i].copy(qb.copy(sv[i]).slerp(P.q[6 + i], k)); }
    else for (let i = 0; i < 4; i++) P.q[10 + i].copy(qb.copy(sv[4 + i]).slerp(P.q[10 + i], w));
  },
  /** after the pose is set: the thing goes into the hand */
  placeItem() { if (this.item) this.item.tick(this.rig, null, 1); },
  // ---------- searching a body ----------
  search(o) { if (this.st !== 'move' || !this.ground) return; this.st = 'loot'; this.t = 0; this.who = o; this.got = false; this.eat = null; copyPose(this.was ||= mkPose(), this.rig.p); this.wasK = 1; sfx.cloth?.(this); },
  s_loot(dt) {
    const o = this.who, D = clips.pick.d / 1.25; this.v.x *= Math.exp(-14 * dt); this.v.z *= Math.exp(-14 * dt); this.v.y -= 22 * dt; moveCapsule(this, dt); this.yaw += angDiff(this.yaw, atan2(o.p.x - this.p.x, o.p.z - this.p.z)) * (1 - Math.exp(-10 * dt)); if (inp.h.drain || inp.p.light) this.t = max(this.t, D);
    if (!this.got && this.t > D * .5) { this.got = true; loot(o); } if (this.t > D * .97 || (this.got && this.t > D * .72 && hypot(inp.lx, inp.ly) > .4)) { this.st = 'move'; copyPose(this.was ||= mkPose(), this.rig.p); this.wasK = 1; this.who = null; }
  },
};
/** everything in somebody's pockets goes into the satchel */
export function loot(o) { const K = o.pockets; if (!K) return; o.pockets = null; const who = o.name || o.k?.name || ''; let n = 0; if (K.money > 0) { earn(K.money, who); n++; } for (const i in K.items) if (give(i, K.items[i], who)) n++; if (!n) note('Empty pockets', who); else sfx.rustle?.(); if (o.folk && !o.foe0) game.crime?.(o.p, .5); }

// ---------- counters, machines and bodies near him ----------
const inside = (S, P) => Math.abs(P.p.y - S.clerk.y) < 1.6;
/** once a frame: what he could buy or take right here */
export function tickTrade(dt, P) {
  if (P.st !== 'move' || !P.ground || P.dead) return; const fight = game.enemies.some(e => e.foe && !e.dead && e.p.distanceToSquared(P.p) < 120);
  if (!fight) for (const S of world.shops) {
    const l = hypot(S.clerk.x - P.p.x, S.clerk.z - P.p.z); if (l > 9 || !inside(S, P) || S.h.gone || S.h.fire) continue; let who = null; for (const e of folk) if (e.spot === S.spot && !e.dead) { who = e; break; } S.who = who;
    if (l < 2.7) { const calm = who && (who.m === 'calm' || who.m === 'watch') && who.p.distanceTo(S.clerk) < 2 && !who.foe; if (calm && !(law.lvl > 0)) offer('Buy', l, () => openSack(S), a.set(S.clerk.x, S.clerk.y + 1.42, S.clerk.z).lerp(P.p, .12).clone(), TITLE[S.kind] || ''); else if (!calm && (who || !active(S.spot)) && !(time.t < S.empty)) offer('Empty the register', l, () => { S.empty = time.t + 900; sfx.register?.(S.clerk); earn(rand(24, 62), 'Out of the register'); game.crime?.(P.p, 1); }, a.set(S.clerk.x, S.clerk.y + 1.1, S.clerk.z).lerp(P.p, .25).clone(), who ? 'Nobody dares to stop you' : 'Nobody is watching', 1.1); } }
  for (const it of world.by.vending || []) { const l = hypot(it.x - P.p.x, it.z - P.p.z); if (l < 1.7 && !it.gone) offer('Buy a cola', l, () => { if (bag.cash < .6) { sfx.empty?.(); note('Not enough change', 'A cola is $0.60'); return; } if (count('soda') >= ITEMS.soda.max) return void give('soda'); spend(.6); sfx.coins?.(P); game.later(.5, () => { sfx.thump?.(it, .6); give('soda', 1, 'Out of the machine'); }); }, a.set(it.x, it.y + 1.2, it.z).clone(), money(.6)); }
  let near = null, nd = 2.1; for (const e of game.enemies) if (e.dead && e.pockets && (!e.rag || e.still > .2 || e.t > 2.6) && !(e.gone > 0)) { const l = hypot(e.p.x - P.p.x, e.p.z - P.p.z); if (l < nd && Math.abs(e.p.y - P.p.y) < 1.3) { nd = l; near = e; } } if (near) offer('Search', nd, () => P.search(near), a.copy(near.p).setY(near.p.y + .55).clone(), near.name || near.k.name, .4);
}

// ---------- the panel ----------
const $ = id => document.getElementById(id); let show = null, sel = null, shop = null, built = '', msg = '', msgT = 0; const P = () => game.player;
let strip = null;
/** what he holds, small above the two strips, with the button that uses it */
export function drawHeld(g, m, FONT, burn) {
  const id = bag.held; if (!id) return; if (!strip) { strip = new Image(); strip.src = 'assets/ui/items.webp'; } const k = m.k, s = 46 * k, x = m.x + m.r + 16 * k, y = m.y + m.r - 126 * k, n = ORDER.indexOf(id), q = count(id); g.save(); g.fillStyle = 'rgba(20,10,6,.62)'; g.beginPath(); g.ellipse(x + s / 2, y + s / 2, s * .60, s * .56, -.05, 0, 6.3); g.fill();
  if (strip.complete && strip.naturalWidth) { const w = strip.naturalWidth / 4, h = strip.naturalHeight / 4; g.drawImage(strip, (n % 4) * w, (n >> 2) * h, w, h, x, y, s, s); } g.textAlign = 'left'; const f = 20 * k; g.font = `800 ${f * .9}px ${FONT}`; if (q > 1) burn('×' + q, x + s * .78, y + s, f * .9, .3); g.font = `700 ${f}px ${FONT}`; burn(`[${label('item')}]`, x + s * 1.28, y + s * .62, f, .35); g.restore();
}
export const openSack = (S = null) => { shop = S; sel = null; built = ''; msg = ''; fill(); sfx.bag?.(); show('bag'); ($('bagG').querySelector(`[data-id="${bag.held}"]`) || $('bagG').querySelector('button') || $('bagX')).focus({ preventScroll: true }); };
const goods = () => shop ? STOCK[shop.kind] || STOCK.stop : ORDER.filter(count), key = (k, t) => { const f = document.createDocumentFragment(), q = document.createElement('kbd'); q.textContent = k; f.append(q, ' ' + t); return f; };
function fill() {
  const L = goods(), G = $('bagG'), now = (shop ? shop.kind : 'bag') + L.join(); $('bagT').textContent = shop ? TITLE[shop.kind] : 'Satchel'; $('bagM').textContent = money(bag.cash);
  if (now !== built) { const had = sel; built = now; G.replaceChildren(...L.map(id => { const e = document.createElement('button'); e.className = 'slot'; e.dataset.id = id; e.setAttribute('aria-label', ITEMS[id].n); const i = document.createElement('i'), n = ORDER.indexOf(id); i.style.backgroundPosition = `${(n % 4) * 100 / 3}% ${(n >> 2) * 100 / 3}%`; const k = document.createElement('b'), q = document.createElement('u'); e.append(i, k, q); e.addEventListener('focus', () => pick(id)); e.addEventListener('pointerenter', () => { if (inp.pad) return; e.focus({ preventScroll: true }); }); e.addEventListener('click', () => { pick(id); first(); }); return e; })); for (let i = L.length; i < 12; i++) { const e = document.createElement('div'); e.className = 'slot'; G.append(e); } sel = had && L.includes(had) ? had : L[0] || null; if (document.body.classList.contains('in-menu') && !$('bag').hidden) (G.querySelector(`[data-id="${sel}"]`) || $('bagX')).focus({ preventScroll: true }); }
  for (const e of G.querySelectorAll('button')) { const id = e.dataset.id, n = count(id); e.children[1].textContent = shop ? n ? `${n}` : '' : n > 1 ? n : ''; e.children[2].textContent = shop ? money(ITEMS[id].price) : ''; e.classList.toggle('held', !shop && bag.held === id); e.classList.toggle('poor', !!shop && (ITEMS[id].price > bag.cash + 1e-6 || n >= ITEMS[id].max)); } card();
}
function pick(id) { if (id === sel) return; sel = id; msg = ''; sfx.tick?.(); card(); }
const line = (t, v, m) => { const e = document.createElement('div'), s = document.createElement('span'), i = document.createElement('i'); s.textContent = `${t} +${v}`; i.style.setProperty('--v', clamp(v / m)); e.append(s, i); return e; };
function card() {
  const T = sel && ITEMS[sel]; $('bagN').textContent = T ? T.n : 'Nothing in here'; $('bagD').textContent = msg || (T ? T.d : 'Shops sell food, matches and bandages. People who lie on the ground still have their pockets full.'); $('bagE').replaceChildren(...(T ? [T.hp && line('Health', T.hp, 100), T.heat && line('Fire', T.heat, 100)].filter(Boolean) : [])); const n = T ? count(sel) : 0; $('bagC').textContent = T ? shop ? `You carry ${n} of ${T.max}` : `${n} of ${T.max}` : '';
  const A1 = $('bagA1'), A2 = $('bagA2'); A1.hidden = !T; A2.hidden = !T || !!shop; if (T) { A1.replaceChildren(key(label('ok'), shop ? `Buy for ${money(T.price)}` : bag.held === sel ? 'Put away' : 'Hold in hand')); A2.replaceChildren(key(inp.pad ? label('alt') : label('item'), VERB[T.how])); } $('bagX').replaceChildren(key(inp.pad ? label('back') : label('bag'), 'Close'));
}
function first() { if (!sel) return; const T = ITEMS[sel]; if (shop) { if (count(sel) >= T.max) { msg = 'No room for more of these.'; sfx.empty?.(); } else if (!spend(T.price)) { msg = 'Not enough money for that.'; sfx.empty?.(); } else { give(sel, 1, '', true); sfx.register?.(shop.clerk); msg = ''; if (shop.who && Math.random() < .45) tell(shop.who, 'sold', 2); } fill(); return; } P().holdItem(bag.held === sel ? null : sel); fill(); }
function second() { if (!sel || shop) return; const id = sel; show(null); if (!P().useItem(id)) P().holdItem(id); }
/** f: opens a screen of the menu */
export function initSack(f) { show = f; $('bagA1').addEventListener('click', first); $('bagA2').addEventListener('click', second); $('bagX').addEventListener('click', () => { sfx.page?.(); show(null); }); }
let lastPad = null;
export function tickSack() { const p = inp.p; if (p.back || p.pause || p.bag && !inp.pad) { sfx.page?.(); show(null); return; } if (p.alt || p.item && !inp.pad) second(); if (lastPad !== inp.pad) { lastPad = inp.pad; card(); } $('bagM').textContent = money(bag.cash); }
