// Sound. Every effect is a real recording (tools/audio renders and packs them) played from where it happens in the world:
// distance, air, walls in the way, the echo of these streets, slow motion, and an orchestral score that follows the fight.
import { hypot } from './num.js';
import { camera, rand, clamp, lerp, damp, V3, time } from './core.js';
import { game, foes } from './state.js';
import { has } from './skills.js';
export const vol = { v: .7, music: .7, head: false };
const DIR = './assets/snd/', RATE = 48000, db = x => 10 ** (x / 20), level = v => clamp(v) ** 1.5, LOW = db(-3); // music sits under the fight
let ac = null, ix = null, W = null, loading = null, now = 0, born = 0, slow = 0, muffle = 0, paused = false, frame = 0;
const buf = {}, echo = {}, B = {}, voices = new Set(), ear = { p: new V3(), r: new V3(1, 0, 0), u: new V3(0, 1, 0), f: new V3(0, 0, -1), v: new V3() };
export const dbg = { log: null, get ac() { return ac; }, B, buf, echo, voices, get ix() { return ix; }, get M() { return M; }, get pool() { return pool; }, holds: () => holds };

// ---------- loading ----------
/** Starts fetching in the background. w: {raycast, fires, props, lamps, up(p) height over the ground, open(p) 0 between houses .. 1 in the fields, under(p) what he walks on, tick(dt)} so this file does not depend on the world. */
export function loadSounds(w) {
  W = w; return loading ||= (async () => {
    const off = new OfflineAudioContext(1, 1, RATE), get = async f => { const r = await fetch(DIR + f, { priority: 'low' }); if (!r.ok) throw new Error(f + ' ' + r.status); return r.arrayBuffer(); };
    // each file opens with one click: where it lands after decoding tells how far this browser shifts the sound
    const file = async f => { const b = await off.decodeAudioData(await get(f + '.mp3')), d = b.getChannelData(0); let k = 0; for (let i = 1, n = .2 * b.sampleRate; i < n; i++) if (Math.abs(d[i]) > Math.abs(d[k])) k = i; buf[f] = { b, s: k / b.sampleRate - ix.click }; };
    ix = await fetch(DIR + 'index.json').then(r => r.json()); await Promise.all([file('body'), file('fire')]); await Promise.all([file('loops'), file('rural'), ...['street', 'roof'].map(async n => { echo[n] = await get(`ir_${n}.wav`); })]); setEcho(); await Promise.all([file('music'), file('motor')]);
  })().catch(e => console.warn('Some sounds did not load:', e?.message || e));
}
async function setEcho() { if (!ac || !B.street) return; for (const n of ['street', 'roof']) if (echo[n] && !B[n].buffer) try { B[n].buffer = await ac.decodeAudioData(echo[n].slice(0)); } catch { } }

// ---------- the mixing desk ----------
const FIRE = db(-2.5), G = (v, to) => { const g = ac.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
const F = (f, to) => { const b = ac.createBiquadFilter(); b.type = 'lowpass'; b.frequency.value = f; b.Q.value = .2; if (to) b.connect(to); return b; };
const to = (p, v, t = .03, at = now) => p.setTargetAtTime(v, at, t);
/** Browsers allow sound only after a click or key press, so this runs from those. */
export function initAudio() {
  if (ac) { if (ac.state !== 'running' && !document.hidden) ac.resume()?.catch?.(() => { }); return; }
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; try { ac = new AC({ sampleRate: RATE, latencyHint: 'interactive' }); } catch { try { ac = new AC(); } catch { return; } } born = performance.now(); now = ac.currentTime;
  B.out = G(level(vol.v), ac.destination); const clip = ac.createWaveShaper(), c = new Float32Array(4097); for (let i = 0; i < c.length; i++) { const x = i / 1024 - 2, a = Math.abs(x); c[i] = Math.sign(x) * (a < .8 ? a : .8 + .19 * Math.tanh((a - .8) / .19)); } clip.curve = c; clip.connect(B.out);
  const trim = G(.5 / 1.482 * db(4.2), clip), lim = ac.createDynamicsCompressor(); lim.threshold.value = -6; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = .002; lim.release.value = .16; lim.connect(trim); // 1.482: the make-up gain browsers add on their own
  B.sum = G(1, lim); B.dull = F(20000, B.sum); B.world = G(1, B.dull); for (const n of ['big', 'fx', 'foley', 'fire', 'amb']) B[n] = G(n === 'big' ? db(2.5) : n === 'fire' ? FIRE : 1, B.world); B.ui = G(1, B.sum); B.near = G(1, B.sum); // near: his own power, clear even when slow motion muffles the world
  B.musV = G(level(vol.music) * LOW, B.sum); B.musF = F(20000, B.musV); B.mus = G(1, B.musF);
  B.send = G(1); B.wet = G(1, B.world); for (const n of ['street', 'roof']) { B[n] = ac.createConvolver(); B[n + 'G'] = G(n === 'street' ? 1 : 0, B.wet); B.send.connect(B[n]); B[n].connect(B[n + 'G']); } setEcho();
  if (ac.state !== 'running') ac.resume()?.catch?.(() => { });
}
export const setVol = (v = vol.v) => { vol.v = v; if (!ac) return; now = ac.currentTime; to(B.out.gain, level(vol.v)); to(B.musV.gain, level(vol.music) * LOW); };
export const setHead = on => { if (vol.head === !!on) return; vol.head = !!on; for (const v of pool.values()) stop(v, .2); pool.clear(); };
if (typeof document !== 'undefined') { document.addEventListener('visibilitychange', () => { if (ac) (document.hidden ? ac.suspend() : ac.resume())?.catch?.(() => { }); }); for (const e of ['pointerdown', 'keydown', 'touchend']) addEventListener(e, initAudio, { passive: true }); }
export const mute = () => { ac?.suspend?.(); };
const awake = () => ac && ix && (ac.state === 'running' || performance.now() - born < 1500);

// ---------- how a sound at a place reaches the ears ----------
const H = {}, q = new V3(), q2 = new V3();
function hear(p, occ = 0) {
  q.copy(p).sub(ear.p); const d = Math.max(q.length(), .01); H.d = d; H.x = q.dot(ear.r) / d; H.y = q.dot(ear.u) / d; H.z = q.dot(ear.f) / d; const back = Math.max(0, -H.z);
  H.pan = H.x * lerp(.25, .68, clamp((d - 1) / 5)); H.g = 5 / Math.max(d, 4) * (1 - .45 * occ) * (1 - .12 * back); // half as loud at twice the distance
  let f = 20000 * Math.exp(-d / 45) * (1 - .4 * back); if (occ) f *= (900 / Math.max(f, 900)) ** (.85 * occ); H.f = Math.max(500, f); H.s = 5 / (2.5 + d * .5) * (1 - .25 * occ); return H; // the echo fades with distance more slowly than the sound itself
}
/** 0: in plain view, .5: over or around an edge, 1: behind a building */
function hidden(p) { if (!W) return 0; let n = 0; for (const h of [.6, 2.6]) { q2.copy(p); q2.y += h; q2.sub(ear.p); const d = q2.length(); if (d > 3 && W.raycast(ear.p, q2.divideScalar(d), d - 1)) n += .5; } return n; }

// ---------- voices ----------
// o: p a place | f something with a place (.p) to follow | g dB | r speed | t delay (s) | at when its loudest instant should fall (s) | bus | w echo amount | ok() still wanted when its time comes
const OWN = { ui: 1, mus: 1, near: 1 }, recent = {}, LIMIT = { punch: [4, .02], smash: [3, .05], fist: [5, .03], ignite: [4, .06], wood: [4, .05], drum: [3, .05], chip: [5, .03], ember: [6, .03], shot: [6, .03], gear: [3, .05], cloth: [2, .06], foot: [4, .05], walk: [6, .04], boom: [4, .05], burst: [5, .05], clang: [3, .05], drop: [3, .08], rollthunder: [2, .5], tick: [3, .03], tuut: [4, .05], chirp: [3, .2], robin: [2, .3], honk: [3, .2], bark: [3, .15], cow: [3, .4], stepgrass: [6, .05], stepgravel: [6, .05], stepwood: [6, .05], bell: [2, .5], scanner: [1, .2], paging: [1, .5], coins: [2, .1] };
const place = v => v.o.f ? (v.at ||= new V3()).copy(v.o.f.p).setY(v.o.f.p.y + (v.o.y ?? 1.1)) : v.o.p;
function voice(n, S, t, o, loop) {
  const F_ = buf[S[0]]; if (!F_) return null; const src = ac.createBufferSource(); src.buffer = F_.b; const bus = B[o.bus || 'fx'], v = { n, o, src, base: db(t[2] + (o.g || 0)), rate: o.r || 1, amp: o.amp ?? 1, want: o.amp ?? 1, occ: 0, loop, start: now, u: now }; let when = now + (o.at !== undefined ? Math.max(0, o.at - (t[3] || 0) / v.rate) : o.t || 0);
  const pos = place(v); v.g = G(0); if (pos) {
    v.occ = v.occT = hidden(pos); hear(pos, v.occ); if (!loop && v.base * H.g < .0012) return null; when += Math.max(0, H.d - 10) / 343; v.lp = F(H.f); src.connect(v.lp); v.lp.connect(v.g);
    if (vol.head) { v.pn = ac.createPanner(); v.pn.panningModel = 'HRTF'; v.pn.rolloffFactor = 0; aim(v, 0); } else { v.pn = ac.createStereoPanner(); v.pn.pan.value = H.pan; } v.g.connect(v.pn); v.pn.connect(bus); v.g.gain.value = v.base * H.g * v.amp;
    if (o.w !== 0) { v.s = G(v.base * H.s * v.amp * (o.w ?? 1), B.send); v.lp.connect(v.s); }
  } else { src.connect(v.g); v.g.gain.value = v.base * v.amp; if (o.pan) { v.pn = ac.createStereoPanner(); v.pn.pan.value = o.pan; v.g.connect(v.pn); v.pn.connect(bus); } else v.g.connect(bus); if (o.w) { v.s = G(v.base * o.w * v.amp, B.send); src.connect(v.s); } }
  src.playbackRate.value = v.rate * (OWN[o.bus] ? 1 : 1 - .38 * slow); v.start = when;
  if (loop) { src.loop = true; src.loopStart = t[0] + F_.s; src.loopEnd = t[1] + F_.s; src.start(when, src.loopStart + rand(t[1] - t[0])); v.end = 1e9; if (v.amp > 0) { const g = v.g.gain.value; v.g.gain.setValueAtTime(0, now); to(v.g.gain, g, .012); } }
  else { const sk = o.skip || 0; src.start(when, Math.max(0, t[0] + F_.s + sk), t[1] - sk); v.end = when + (t[1] - sk) / v.rate * 1.7; if (sk) { v.g.gain.setValueAtTime(0, now); to(v.g.gain, v.base, .06); } }
  src.onended = () => { voices.delete(v); for (const k of ['src', 'lp', 'g', 'pn', 's']) v[k]?.disconnect(); }; voices.add(v); return v;
}
const aim = (v, t) => { const x = H.x, y = H.y, z = -H.z; if (t) { to(v.pn.positionX, x, t); to(v.pn.positionY, y, t); to(v.pn.positionZ, z, t); } else { v.pn.positionX.value = x; v.pn.positionY.value = y; v.pn.positionZ.value = z; } };
export function play(n, o = {}) {
  if (!awake()) return null; const S = ix.one[n]; if (!S || !buf[S[0]]) return null; now = ac.currentTime; const R = recent[n] ||= { t: -9, k: [] }, [most, gap] = LIMIT[n] || [4, .04], when = now + (o.t || o.at || 0); if (Math.abs(when - R.t) < gap && !o.at) return null;
  let same = 0, old = null, quiet = null; for (const v of voices) { if (v.n === n && !v.off) { same++; if (!old || v.start < old.start) old = v; } if (!v.loop && !v.off && v.o.bus !== 'mus' && (!quiet || v.base * v.amp < quiet.base * quiet.amp)) quiet = v; } if (same >= most) stop(old, .06); else if (voices.size > 46 && quiet) stop(quiet, .05);
  let k = 0; const N = S.length - 1; if (o.take !== undefined) k = o.take % N; else if (N > 1) do k = Math.random() * N | 0; while (R.k.includes(k)); R.k.push(k); while (R.k.length > (N > 3 ? 2 : 1)) R.k.shift(); R.t = when;
  const own = o.bus === 'mus', v = voice(n, S, S[1 + k], { ...o, p: o.p && !o.live ? o.p.clone() : o.p, r: (o.r || 1) * (own ? 1 : 1 + rand(-.045, .045)), g: (o.g || 0) + (own ? 0 : rand(-1.2, 1.2)) }); if (dbg.log && v) dbg.log.push([+now.toFixed(3), +v.start.toFixed(3), n, k, +(20 * Math.log10(v.g.gain.value + 1e-6)).toFixed(1)]); return v;
}
const loop = (n, o = {}) => { if (!awake()) return null; const S = ix.loop[n]; now = ac.currentTime; return S && buf[S[0]] ? voice(n, S, S[1 + (o.take || 0)], o, true) : null; };
function stop(v, rel = .12) { if (!v || v.off) return; v.off = true; now = ac.currentTime; if (v.start > now + rel) voices.delete(v); for (const g of [v.g, v.s]) if (g) { g.gain.cancelScheduledValues(now); to(g.gain, 0, rel / 4); } try { v.src.stop(Math.max(now, 0) + rel * 1.4); } catch { } }
function tickVoices(dt) {
  for (const v of voices) { if (v.off) continue; if (v.o.ok && v.start > now + .02 && !v.o.ok()) { stop(v, .02); continue; } if (now - v.u < .028) continue; const el = now - v.u; v.u = now; if (!v.loop && v.end - now < .12) continue; const sl = OWN[v.o.bus] ? 1 : 1 - .38 * slow; v.amp = damp(v.amp, v.want, 9, el);
    if (v.o.free) continue; const pos = place(v); let r = v.rate * sl; if (pos) { if (now > (v.look || 0)) { v.look = now + .22; v.occT = hidden(pos); } v.occ = damp(v.occ, v.occT, 8, el); hear(pos, v.occ); to(v.g.gain, v.base * H.g * v.amp); if (v.s) to(v.s.gain, v.base * H.s * v.amp * (v.o.w ?? 1)); to(v.lp.frequency, H.f); vol.head && v.pn.positionX ? aim(v, .03) : v.pn.pan && to(v.pn.pan, H.pan);
      if (v.o.v) r *= clamp(343 / (343 + q2.copy(v.o.v).sub(ear.v).dot(q) / H.d), .8, 1.25); } // Doppler
    if (Math.abs(r - (v.r1 || v.rate)) > .003) { v.r1 = r; to(v.src.playbackRate, r, .04); } }
}
let duckT = 0, duckX = 0;
/** a loud blast pushes everything else back for a moment, as ears do */
function duck(x, hold, rel) { if (now < duckT && x < duckX) return; duckT = now + hold + rel * .4; duckX = x; for (const [b, k] of [['fx', .3], ['foley', 1], ['amb', .9], ['fire', .7], ['mus', .55]]) { const g = B[b].gain; g.cancelScheduledValues(now); const g1 = b === 'fire' ? FIRE : 1; to(g, g1 * db(-x * k), .012); to(g, g1, rel / 3, now + hold); } }

// ---------- sustained powers: two copies of a loop, left and right ----------
const holds = {};
function hold(n, g, r = 1, atk = .05, rel = .12, bus = 'fx', w = .25) {
  let h = holds[n]; if (!h) { if (g < .004 || !awake()) return; const v = [-.5, .5].map((pan, i) => loop(n, { pan, bus, w, g: -3, amp: 0, free: 1, take: ix.loop[n]?.length > 2 ? i : 0 })); if (!v[0]) return; h = holds[n] = { v, g: 0, r: 0, q: 0 }; }
  if (Math.abs(g - h.g) > .015 || (g < .004) !== (h.g < .004)) { for (const v of h.v) { to(v.g.gain, v.base * g, g > h.g ? atk : rel); if (v.s) to(v.s.gain, v.base * w * g, g > h.g ? atk : rel); } h.g = g; } r *= 1 - .38 * slow; if (Math.abs(r - h.r) > .004) { h.v.forEach((v, i) => to(v.src.playbackRate, r * (1 + i * .011), .06)); h.r = r; }
  if (g < .004) { h.q += 1; if (h.q > 90) { for (const v of h.v) stop(v, .05); delete holds[n]; } } else h.q = 0;
}
// ---------- things that burn: the loudest few each get a loop ----------
const pool = new Map(), extra = new Map();
function fires() {
  const C = [], add = (k, p, n, g, o) => { const s = g * 5 / Math.max(p.distanceTo(ear.p), 3) * (pool.has(k) ? 1.4 : 1); if (s > .03) C.push({ k, p, n, g, s, o }); };
  for (const s of game.shots) add(s, s.p, 'flame', s.k === 'nade' ? .22 : s.big ? .62 : .4, { v: s.v, r: s.big ? 1.05 : 1.25, w: .5 });
  if (frame % 5 === 0) {
    for (const f of W.fires) { const e = f.life > 1e6, k = clamp((f.life - f.age) / 1.5) * clamp(f.age * 4 + .3); add(f, f.p, e || f.r > .95 ? 'bigfire' : 'smallfire', (e ? .8 : f.r) * k); }
    if (W.blaze) { for (const l of W.blaze.lumps) add(l, l.p, l.w > 1.6 ? 'bigfire' : 'smallfire', clamp(.35 + l.w * .13, 0, 1.5), { r: l.h > 2.4 ? .9 : 1.06 }); for (const h of W.blaze.homes) if (h.fire) add(h, h.fire.pl ? h.fire.pl.p : h.fire.s0, 'bigfire', 1.9 * h.fire.k * clamp(h.fire.R / h.fire.Rm + .25), { r: .78, w: .6 }); }
    for (const x of W.props) if (x.lit) add(x, x.m.position, 'bigfire', .75 * clamp(x.burn * 6 + .25)); for (const e of game.enemies) if (e.burn > 0) add(e, e.p, 'bodyfire', 1.1, { v: e.v }); for (const l of W.lamps) if (l.distanceTo(ear.p) < 14) add(l, l, 'hum', 1, { w: 0 });
    for (const [k, x] of extra) x.t < now ? extra.delete(k) : add(k, x.p, x.n, x.g, { r: x.r });
    C.sort((a, b) => b.s - a.s); C.length = Math.min(C.length, 10); const keep = new Set(C.map(c => c.k)); for (const [k, v] of pool) if (!keep.has(k)) { stop(v, game.shots.includes(k) ? .1 : .4); pool.delete(k); }
  } else for (const [k, v] of pool) if (v.n === 'flame' && !game.shots.includes(k)) { stop(v, .1); pool.delete(k); }
  for (const c of C) { let v = pool.get(c.k); if (!v || v.off) { v = loop(c.n, { p: c.p, bus: 'fire', w: .3, amp: c.n === 'flame' ? c.g : 0, ...c.o }); if (!v) continue; pool.set(c.k, v); } v.want = c.g; }
}
// ---------- anything else that sounds on and on: engines, sirens, a creek, a radio. Whoever wants one asks for it again every frame ----------
const kept = new Map(), asked = [];
/** key: any object that stays the same while the sound goes on; g loudness, r speed; o {bus, w, v velocity for the Doppler shift, y, take} */
export const sound = (key, n, p, g, r = 1, o) => { if (g > .003) asked.push({ key, n, p, g, r, o, s: 0 }); };
/** wide sounds without a place: wind, crickets */
export const bed = (n, g, r = 1, atk = .5, rel = .5) => hold(n, g, r, atk, rel, 'amb', 0);
function sustained() {
  if (!asked.length && !kept.size) return; for (const c of asked) c.s = c.g * 5 / Math.max(c.p.distanceTo(ear.p), 3) * (kept.has(c.key) ? 1.35 : 1) * (c.o?.far || 1); asked.sort((a, b) => b.s - a.s); if (asked.length > 15) asked.length = 15; const C = new Map(); for (const c of asked) if (c.s > .004) C.set(c.key, c);
  for (const [k, v] of kept) { const c = C.get(k); if (!c || v.off || v.n !== c.n) { stop(v, .3); kept.delete(k); } } for (const [k, c] of C) { let v = kept.get(k); if (!v) { v = loop(c.n, { p: c.p, bus: 'fx', w: .3, amp: 0, live: 1, ...c.o }); if (!v) continue; kept.set(k, v); } v.want = c.g; v.rate = c.r; v.o.p = c.p; if (c.o?.v) v.o.v = c.o.v; } asked.length = 0;
}
// ---------- the score: four layers of one eight-bar phrase, brought in as the fight grows ----------
const M = { on: null, lv: { strings: 0, pulse: 0, drums: 0, brass: 0 }, t0: 0, mode: '', bar: -1, brass: 0, cue: null }, BAR = 60 / 108 * 4;
function layers(t0 = now + .03) { layersOff(.1); if (!awake() || !buf.music) return; M.t0 = t0; M.on = {}; M.bar = -1; const s = buf.music.s; for (const n in M.lv) { const t = ix.loop[n][1], src = ac.createBufferSource(), g = G(0, B.mus); src.buffer = buf.music.b; src.loop = true; src.loopStart = t[0] + s; src.loopEnd = t[1] + s; src.connect(g); src.start(t0, t[0] + s); M.on[n] = { src, g, base: db(t[2]) }; M.lv[n] = 0; } }
function layersOff(rel = .5) { if (!M.on) return; for (const n in M.on) { const L = M.on[n]; L.g.gain.cancelScheduledValues(now); to(L.g.gain, 0, rel / 4); L.src.stop(now + rel * 1.4); } M.on = null; }
function cue(n, o = {}) { if (M.cue) stop(M.cue, .4); return M.cue = play(n, { bus: 'mus', ...o }); }
export const music = {
  title() { M.mode = 'title'; if (ac) { now = ac.currentTime; if (M.cue) stop(M.cue, .8); layersOff(1); } }, calm() { M.mode = 'calm'; if (ac) { now = ac.currentTime; if (M.cue) stop(M.cue, .8); layersOff(1); } },
  hush() { M.mode = 'gap'; if (ac) { now = ac.currentTime; if (M.cue) stop(M.cue, .8); layersOff(1.6); } }, // quiet before a wave
  rise(t) { cue('rise', { skip: Math.max(0, 3.58 - t), g: -2 }); }, // its peak falls t seconds from now
  wave() { M.mode = 'fight'; if (!ac) return; now = ac.currentTime; M.cue = null; layers(now + .05); for (const n of ['strings', 'pulse', 'drums']) { M.lv[n] = 1; const L = M.on?.[n]; if (L) L.g.gain.setValueAtTime(L.base, now + .04); } cue('start', { t: .03 }); },
  clear(next) { M.mode = 'gap'; if (!ac) return; now = ac.currentTime; layersOff(.9); if (!next) cue('win', { t: .12 }); }, dead() { M.mode = 'dead'; if (!ac) return; now = ac.currentTime; layersOff(.6); cue('dead', { t: .05 }); },
};
function score(dt) {
  if (!buf.music) return; if (!M.mode) M.mode = game.mode === 'title' ? 'title' : game.mode === 'fight' ? 'gap' : 'calm'; const fight = M.mode === 'fight', play_ = fight || M.mode === 'title' || M.mode === 'calm'; if (play_ && !M.on) layers(); if (!M.on) return; const E = foes(), P = game.player, L = M.lv, tg = { strings: M.mode === 'title' ? .9 : 1, pulse: 0, drums: 0, brass: 0 };
  if (fight) { tg.pulse = 1; tg.drums = .85; const bar = Math.floor((now + .08 - M.t0) / BAR); if (bar !== M.bar) { M.bar = bar; if (bar % 2 === 0) { const heat = E.length / 9 + game.wave / 14 + (E.some(e => e.kind === 'boss') ? .6 : 0) + (P.hp < 35 ? .2 : 0) + Math.min(game.combo, 40) / 90; M.brass = heat > (M.brass ? .42 : .55) ? clamp(.65 + heat * .3) : 0; } } tg.brass = M.brass; tg.drums = .85 + .15 * (M.brass > 0); } else if (M.mode === 'calm') tg.pulse = E.length ? .55 : 0;
  for (const n in L) { const w = tg[n]; if (Math.abs(w - L[n]) < .002) continue; L[n] = damp(L[n], w, w > L[n] ? n === 'brass' ? 9 : M.mode === 'title' ? .9 : 1.8 : 1.1, dt); if (Math.abs(w - L[n]) < .004) L[n] = w; to(M.on[n].g.gain, M.on[n].base * L[n], .04); }
}
// ---------- footsteps, from the animation itself ----------
// where in the stride each foot lands (measured from the animations): the hero strolling, the hero running, the Wardens
const DOWN = { slow: [.04, .54], run: [.10, .60] };
function steps(o, hs, f) { const a = o.ph1 ?? o.ph, b = o.ph, k = clamp((hs - 1.4) / 3); o.ph1 = b; if (b - a > .5 || b <= a) return; for (let i = 0; i < 2; i++) { const c = lerp(DOWN.slow[i], DOWN.run[i], k); if (Math.floor(b - c) > Math.floor(a - c) && now - (o.stp || 0) > .11) { o.stp = now; f(i); } } }

/** one step: the sole on whatever lies under it */
function tread(o, n, g, r, wall) { const u = wall ? '' : W.under?.(o.p) || ''; if (u) play('step' + u, { f: o, y: .1, g: g + (n === 'walk' ? -3 : 1), r: r * (n === 'bigstep' ? .85 : 1), bus: 'foley', w: u === 'wood' ? .7 : .2 }); if (!u || n === 'bigstep') play(n, { f: o, y: .1, g, r, bus: 'foley', w: .8 }); else if (u !== 'wade') play(n, { f: o, y: .1, g: g - 9, r: r * .9, bus: 'foley', w: .2 }); }
// ---------- once a frame ----------
/** dt in real seconds */
export function tickAudio(dt, isPaused) {
  if (!ac || !W) return; frame++; now = ac.currentTime; if (ac.state !== 'running') { if (frame % 60 === 0 && !document.hidden && navigator.userActivation?.hasBeenActive !== false) ac.resume()?.catch?.(() => { }); return; }
  const P = game.player, title = game.mode === 'title'; ear.p.copy(camera.position); ear.r.set(1, 0, 0).applyQuaternion(camera.quaternion); ear.u.set(0, 1, 0).applyQuaternion(camera.quaternion); ear.f.set(0, 0, -1).applyQuaternion(camera.quaternion); if (title) ear.v.set(0, 0, 0); else ear.v.copy(P.v);
  slow = damp(slow, isPaused ? 0 : clamp((1 - time.scale) / .72), 16, dt); if (isPaused !== paused) { paused = isPaused; for (const b of [B.world, B.near]) to(b.gain, paused ? 0 : 1, paused ? .05 : .12); }
  muffle = Math.max(0, muffle - dt * .75); const weak = !title && !P.dead && P.hp < 30 ? 1 - P.hp / 30 : 0; let cut = 20000 * Math.exp(-3.1 * slow - 2.6 * muffle * muffle - 1.5 * weak); if (P.dead) cut = Math.min(cut, 1400); if (Math.abs(Math.log(cut / (B.cut || 1))) > .03) { B.cut = cut; to(B.dull.frequency, cut, .03); }
  const mc = paused ? 650 : 20000 * Math.exp(-2.9 * slow - 1.2 * muffle * muffle); if (Math.abs(Math.log(mc / (B.mc || 1))) > .03) { B.mc = mc; to(B.musF.frequency, mc, .05); }
  const roof = W.open ? W.open(ear.p) : 0; if (Math.abs(roof - (B.rf ?? -1)) > .02) { B.rf = roof; to(B.roofG.gain, Math.sin(roof * 1.5708) * db(B.lvR), .2); to(B.streetG.gain, Math.cos(roof * 1.5708) * db(B.lvS), .2); }
  if (!paused) {
    const st = P.st, v = P.v, hs = hypot(v.x, v.z), sp = hypot(hs, v.y), on = !title && !P.dead, ch = on ? clamp(P.charge / .7) : 0, hot = on && P.flaming;
    if (hot && !B.hot) play('cast', { f: P, g: -3 }); if (!hot && B.hot) play('deadlighter', { f: P, g: 5, r: .85 }); B.hot = hot; hold('flame', hot ? 1 : 0, 1, .06, .09); hold('jet', on && P.fly ? lerp(.55, 1, clamp(sp / 22)) : 0, .9 + clamp(sp / 34) * .28, .06, .1); hold('wings', on && st === 'wings' ? lerp(.4, 1, clamp((P.ws - 8.5) / 26)) : 0, .88 + clamp((P.ws || 0) / 42) * .24, .1, .15);
    hold('slide', on && st === 'slide' ? clamp(P.ss / 15) : 0, .85 + clamp((P.ss || 0) / 27) * .25, .03, .1); hold('absorb', on && P.draining ? 1 : 0, 1, .15, .15); hold('charge', ch > .25 && has('charge') ? ch : 0, .8 + ch * .35, .06, .04); hold('bodyfire', on && (st === 'wall' || (P.sprint && P.ground && hs > 8)) ? .45 : 0, 1.15, .1, .15, 'foley');
    hold('wind', on ? clamp((sp - 9) / 32) ** 1.2 * (st === 'dive' ? 1.2 : 1) + clamp(((W.up?.(ear.p) ?? 2) - 6) / 45) * .16 : .02, .8 + clamp(sp / 48) * .5, .12, .2, 'amb', 0); hold('heart', weak > 0 ? .55 + .45 * weak : 0, 1 + weak * .35, .1, .2, 'foley', 0);
    if (on && ((P.ground && st === 'move') || st === 'wall') && hs + (st === 'wall' ? 9 : 0) > .5) steps(P, hs, i => { tread(P, 'foot', clamp((hs - 2) / 8) * 5 - 1.5 + (st === 'wall' ? 2 : 0), st === 'wall' ? 1.08 : 1, st === 'wall'); if (Math.random() < .35) play('cloth', { f: P, g: -3 + clamp(hs / 13) * 4, bus: 'foley', w: .2 }); }); else P.ph1 = P.ph;
    for (const e of game.enemies) { if (e.car || e.beast) continue; if (e.dead || !e.ground || e.p.distanceToSquared(ear.p) > 400) { e.ph1 = e.ph; continue; } const s = hypot(e.v.x, e.v.z); if (s < .7) { e.ph1 = e.ph; continue; } steps(e, s, () => { tread(e, e.k.armor ? 'bigstep' : 'walk', clamp((s - 1.5) / 4) * 4, 1); if (Math.random() < .25) play('cloth', { f: e, g: -2, bus: 'foley', w: .2 }); }); }
    if (on && P.ult >= 100 && (B.ult ?? 100) < 100) play('ready', { f: P }); B.ult = P.ult; fires();
  }
  if (!paused) W.tick?.(dt, ear); else asked.length = 0; sustained(); score(dt); tickVoices(dt);
}
export { stop, ear, awake };
B.lvS = -7; B.lvR = -12; // how strong the echo is between buildings and on a roof, against the sound itself

// ---------- what happened ----------
const C = p => p.clone ? p.clone() : p, near = (p, r) => new V3(p.x + rand(-r, r), p.y + rand(.1, .5), p.z + rand(-r, r)), size = s => 20 * Math.log10(s);
const settle = (p, n, r = 2.5) => { let c = 0; for (const v of voices) c += v.n === 'ember' || v.n === 'chip'; n = Math.min(n, 9 - c); for (let i = 0; i < n; i++) play(Math.random() < .55 ? 'ember' : 'chip', { p: near(p, r), t: rand(.15, 1.5), g: rand(-2, 5) }); };
const shock = (p, s) => { if (!awake()) return; now = ac.currentTime; const d = Math.max(p.distanceTo(ear.p), 3), k = clamp(s * 9 / d); duck(3 + 9 * k, .1 + .25 * k, .5 + .9 * k); if (d < 6 * s) muffle = Math.max(muffle, clamp(1.1 - d / (7 * s))); };
const push = x => { if (awake()) { now = ac.currentTime; duck(x, .05, .3); } };
export const sfx = {
  // the hero's body
  swing(P, m) { const ok = () => P.mv === m && P.st === 'atk'; m.h.forEach((h, i) => { if (!h[3]) return; const big = m.heavy && i === m.h.length - 1; play(big ? 'heavyfist' : 'fist', { f: P, at: h[0], ok, g: i && !big ? -2 : 0 }); if (!i || big) play(big ? 'bigswing' : 'swing', { f: P, at: h[0], ok, g: big ? -3 : -2 }); }); play('cloth', { f: P, g: 3, bus: 'foley', w: .2 }); },
  blow(e, m) { const p = C(e.mid); if (m.heavy) { play('smash', { p }); play('lashhit', { p, g: -9, r: .85 }); push(3); } else play('punch', { p }); play('fist', { p, g: m.heavy ? 2 : -4, r: .88 }); play('cloth', { p, g: 7 }); if (m.heavy) settle(p, 2, 1); },
  land(P, v) { if (v > 13) { play('landhard', { f: P, y: .1, g: clamp((v - 13) / 20) * 5 }); push(3); } else if (v > 3) play('land', { f: P, y: .1, g: clamp((v - 3) / 10) * 6 - 3, bus: 'foley' }); play('cloth', { f: P, g: 2, bus: 'foley', w: .2 }); }, jump(P) { play('foot', { f: P, y: .1, g: 5, r: 1.1, bus: 'foley' }); play('cloth', { f: P, g: 5, bus: 'foley', w: .2 }); },
  dodge(P) { play('dash', { f: P }); play('cloth', { f: P, g: 6, bus: 'foley', w: .2 }); }, perfect(P) { play('slow', { bus: 'ui', g: -4 }); play('stepout', { f: P, g: 4, r: .7 }); }, hurt(P, n = 10) { play('hurt', { f: P, g: clamp(n / 25) * 5 - 3 }); play('cloth', { f: P, g: 4, bus: 'foley', w: .2 }); if (n > 18) shock(P.p, .5); }, empty(P) { P ? play('deadlighter', { f: P, g: 4 }) : play('deadlighter', { bus: 'ui', g: 2 }); },
  // fire
  cast(p, big) { play(big ? 'bigcast' : 'cast', { p }); if (big) push(3); }, lob(p) { play('cast', { p, r: .8 }); }, ignite(p) { play('ignite', { p }); }, feet(P, s = 1) { play('feet', { f: P, y: .1, g: size(s) }); if (s > 1.9) play('burst', { f: P, y: .1, g: -5 }); },
  impact(p, who) { play('burst', { p, g: -4 }); if (who) play('punch', { p, g: -3, r: .9 }); settle(p, 2, 1.2); },
  boom(p, s = 1) { p = C(p); if (s >= .8) { play('boom', { p, g: size(s), bus: 'big', w: 1.2 }); play('rollthunder', { p: near(p, 1), g: 13 + size(s), t: .22, r: 1.05, bus: 'big' }); } else { play('burst', { p, g: size(s) + 3, bus: 'big' }); if (s >= .55) play('boom', { p, g: size(s) - 6, r: 1.18, bus: 'big' }); } settle(p, s * 6 | 0, 1 + s * 2.5); shock(p, s); },
  lash(P) { play('lash', { f: P, at: .24 }); play('cloth', { f: P, g: 4, bus: 'foley', w: .2 }); }, lashHit(e) { play('lashhit', { f: e }); }, fling(P, e) { play('bigswing', { f: P, g: 3 }); play('smash', { p: C(e.mid) }); push(3); }, geyser(p) { play('geyser', { p, bus: 'big', w: 1.2 }); shock(p, .5); settle(p, 3); }, slam(p, s = 1) { play('slam', { p, g: size(s), bus: 'big' }); settle(p, 4 * s | 0, 2.5); shock(p, .5 * s); },
  novaUp(P) { return play('novaup', { f: P, bus: 'near', skip: .25, g: 2 }); /* its climax falls on the blast, 1.25 s from now */ }, nova(p, up) { if (up) stop(up, .06); p = C(p); play('nova', { p, bus: 'big', w: 1.3 }); play('rollthunder', { p: near(p, 1), g: 18, t: .5, bus: 'big' }); settle(p, 9, 8); shock(p, 1.5); },
  twist(p) { extra.set(p, { p, n: 'wings', g: .9, r: 1.15, t: now + .7 }); play('wingbeat', { p, g: -5, r: .8 }); },
  // flight and steps through fire
  dive(P) { play('dash', { f: P, r: .75, g: 2 }); play('bigswing', { f: P, g: 2, r: .8 }); }, wingsOpen(P) { play('wingopen', { f: P }); }, wingsShut(P) { play('swing', { f: P, r: .7, g: 2 }); play('cloth', { f: P, g: 4, bus: 'foley', w: .2 }); }, beat(P) { play('wingbeat', { f: P }); }, stepOut(P) { play('stepout', { p: C(P.mid) }); }, stepIn(P) { play('stepin', { p: C(P.mid) }); play('foot', { f: P, y: .1, g: 5, bus: 'foley' }); }, slide(P) { play('dash', { f: P, y: .2, r: .85, g: 1 }); play('land', { f: P, y: .1, g: 3, bus: 'foley' }); },
  // the Wardens
  clang(p) { play('clang', { p }); }, windup(e, t, big) { const ok = () => e.st === 'wind' && !e.dead; play('cloth', { f: e, g: 8 }); if (big) play('bigstep', { f: e, y: .1, g: 4 }); play(big ? 'bigswing' : 'swing', { f: e, at: t, ok, g: big ? 4 : 5, r: big ? .8 : .92 }); }, aim(e) { play('bolt', { f: e, g: 3 }); }, drop(p, g = 0) { play('drop', { p, g }); },
  gun(p, q, hit, wall) { play('shot', { p }); play('casing', { p: near(p, .8), t: rand(.35, .6), g: 2 }); if (hit) return; const d = q2.copy(q).sub(p), l = d.length(); d.divideScalar(l); const along = clamp(q.clone().copy(ear.p).sub(p).dot(d), 0, l), by = p.clone().addScaledVector(d, along); if (by.distanceTo(ear.p) < 6) play('bullet', { p: by }); if (wall) { play('chip', { p: C(q), g: 5 }); if (Math.random() < .3) play('ricochet', { p: C(q) }); } },
  // things
  door(p, open) { play(open ? 'dooropen' : 'cardoor', { p }); }, crash(p, v) { const k = clamp(v / 9, .12, 1.5); play('drum', { p, g: size(k) + 4, r: rand(.6, .8) }); if (v > 2.5) play('smash', { p, g: size(k) - 2, r: .8 }); if (v > 4) { play('shrapnel', { p, t: .03, g: size(k) }); settle(p, k * 4 | 0, 2); } if (v > 8) push(3); }, glass(p, k = 1) { play('chip', { p, g: 6 + size(k), r: 1.5 }); play('casing', { p, t: .05, g: 10 + size(k), r: .8 }); play('shrapnel', { p, t: .04, g: size(k) - 4, r: 1.35 }); }, thump(p, k = .5) { play('punch', { p, g: size(clamp(k, .2, 1.4)) + 3, r: .7 }); play('cloth', { p, g: 8 }); }, knock(kind, p, v) { play(kind === 'crate' ? 'wood' : 'drum', { p, g: size(clamp(v, .12, 1.2)) + 2 }); }, crack(p) { play('smashwood', { p }); settle(p, 2, 1); }, collapse(p, k = 1) { play('boom', { p, g: 3 + size(k), r: .62, bus: 'big', w: 1.2 }); for (let i = 0; i < 6; i++) play('smashwood', { p: near(p, 4), t: .05 + i * rand(.16, .34), g: 5 + size(k) - i, r: rand(.5, .8), w: .8 }); for (let i = 0; i < 4; i++) play('drum', { p: near(p, 4), t: .4 + i * .3, g: 2, r: rand(.4, .6) }); settle(p, 8, 4); push(4); }, burstBarrel(p) { play('drum', { p, g: 5, r: .8 }); play('shrapnel', { p, t: .06 }); }, bounce(p) { play('chip', { p, g: 5, r: .8 }); },
  // vehicles
  horn(c, k = 1) { return play(c.m?.mass > 4000 ? 'airhorn' : 'tuut', { f: c, y: .9, g: size(k), take: c.m?.mass > 4000 ? 0 : Math.floor((c.seed || 0) * 2.99), v: c.v }); }, toot(c, k = .8) { return play('tuut', { f: c, y: .9, g: size(k), take: 3, r: .92 + (c.seed || .5) * .16 }); }, starter(c) { play('starter', { f: c, y: .8 }); }, engineOff(c) { play('engineoff', { f: c, y: .8 }); }, shift(c) { play('shifter', { f: c, y: .8 }); }, backfire(p) { play('backfire', { p }); }, bump(p, k = 1) { play('bump', { p, g: size(clamp(k, .15, 1.4)) }); },
  // the house, the shops, his pockets
  houseDoor(p, open) { play(open ? 'housedoor' : 'doorshut', { p }); }, shopBell(p) { play('shopbell', { p }); }, register(p) { play('register', { p }); }, coins(o) { play('coins', o ? { f: o } : { bus: 'ui', g: 6 }); }, rustle(o) { play('rustle', o ? { f: o } : { bus: 'ui', g: 6 }); }, bag() { play('zipbag', { bus: 'ui', g: 4 }); }, bite(o) { play('bite', { f: o, y: 1.6 }); }, gulp(o) { play('gulp', { f: o, y: 1.6 }); }, can(o) { play('canopen', { f: o, y: 1.2 }); }, match(o) { play('strike', { f: o, y: 1.2, g: 4 }); }, splash(p, k = 1) { play('splash', { p, g: size(k) }); },
  siren(p) { return play('fieldsiren', { p, g: 16, w: 1.4, bus: 'amb' }); }, paging(o) { return play('paging', o ? { ...o } : { bus: 'ui' }); }, scanner(o, take) { return play('scanner', { ...o, take }); },
  // menus and progress
  tick() { play('tick', { bus: 'ui' }); }, press() { play('strike', { bus: 'ui' }); }, page() { play('page', { bus: 'ui' }); }, brand() { play('brand', { bus: 'ui' }); }, lesson() { play('lesson', { bus: 'ui' }); }, level() { play('level', { bus: 'ui' }); },
};
