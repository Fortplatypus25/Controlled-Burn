// Keyboard and mouse, or one controller: whichever was used last, never both at once. Both fill the same action state.
import { hypot } from './num.js';
import { canvas, clamp } from './core.js';
export const inp = { mx: 0, my: 0, lx: 0, ly: 0, gas: 0, brake: 0, drive: false, pad: false, padName: '', family: 'xbox', sens: 1, invert: false, dead: .14, locked: false, h: {}, p: {}, r: {}, heldT: {}, rumbleOn: true, echo: false, unknown: false, lostPad: false, lostLock: false };
export const menu = { open: false };

// ---------- what each input does ----------
// One input, one action. The combo button (LB / L1) does nothing alone: held, it gives other buttons a second meaning, written '+A'.
export const DEF = {
  key: { fwd: ['KeyW'], lft: ['KeyA'], rev: ['KeyS'], rgt: ['KeyD'], jump: ['Space'], sprint: ['ShiftLeft', 'ShiftRight'], dodge: ['KeyQ'], slide: ['KeyC'], step: ['KeyE'], geyser: ['KeyX'], wings: ['KeyB'], fly: ['KeyV'], light: ['Mouse0'], heavy: ['KeyR'], lash: ['KeyT'], shoot: ['Mouse2'], flame: ['KeyF'], grenade: ['KeyG'], drain: ['KeyZ'], ult: ['Digit1'], use: ['KeyH'], bag: ['KeyI'], map: ['KeyM'], item: ['KeyJ'], tree: ['Tab'], pause: ['KeyP'] },
  pad: { jump: 'A', sprint: 'L3', dodge: 'B', slide: '+B', step: 'R3', geyser: '+A', wings: 'LT', fly: 'RB', light: 'X', heavy: 'Y', lash: '+X', shoot: 'RT', flame: '+RT', grenade: '+Y', drain: 'DOWN', ult: 'UP', use: 'RIGHT', bag: 'LEFT', map: '+RIGHT', item: '+LEFT', tree: 'VIEW', pause: 'MENU' },
  mod: 'LB', swap: false, device: 'auto', names: 'auto' };
const MENU = { key: { Escape: 'pause', KeyP: 'pause', Tab: 'tree', Enter: 'ok', Backspace: 'back', ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right' }, pad: { A: 'ok', B: 'back', X: 'alt', VIEW: 'tree', PAD: 'tree', MENU: 'pause', UP: 'up', DOWN: 'down', LEFT: 'left', RIGHT: 'right' } };
export const ACTIONS = [...new Set([...Object.keys(DEF.pad), ...Object.values(MENU.key), ...Object.values(MENU.pad)])];
const copy = o => JSON.parse(JSON.stringify(o)), STORE = 'burn.controls';
export const binds = copy(DEF); let layouts = {}, keyMap = {}, padMap = {}; // layouts: how each controller that was set up by hand reports its buttons
function index() { keyMap = { Escape: 'pause' }; padMap = { PAD: 'tree' }; for (const a in binds.key) for (const c of binds.key[a]) keyMap[c] = a; for (const a in binds.pad) padMap[binds.pad[a]] = a; }
export function saveBinds() { index(); try { localStorage.setItem(STORE, JSON.stringify({ ...binds, layouts })); } catch { } }
try { const s = JSON.parse(localStorage.getItem(STORE)) || {}, str = v => typeof v === 'string' && v;
  for (const a in DEF.key) if (Array.isArray(s.key?.[a]) && s.key[a].length && s.key[a].every(str)) binds.key[a] = s.key[a]; for (const a in DEF.pad) if (str(s.pad?.[a])) binds.pad[a] = s.pad[a]; for (const k of ['mod', 'device', 'names']) if (str(s[k])) binds[k] = s[k]; binds.swap = !!s.swap; if (s.layouts && typeof s.layouts === 'object') layouts = s.layouts;
  // an action that is newer than the saved setup takes a free place if its usual one is in use
  const SPARE = { key: ['KeyK', 'KeyL', 'KeyN', 'KeyO', 'KeyU', 'KeyY', 'Digit2', 'Digit3'], pad: ['+UP', '+DOWN', '+RT', '+LT', '+RB', '+B', '+X', '+Y'] };
  for (const d of ['key', 'pad']) for (const a in DEF[d]) if (s[d] && !s[d][a]) { const used = new Set(Object.entries(binds[d]).filter(e => e[0] !== a).flatMap(e => e[1])), now = [].concat(binds[d][a]); if (now.some(x => used.has(x))) { const f = SPARE[d].find(x => !used.has(x)); if (f) binds[d][a] = d === 'key' ? [f] : f; } }
  for (const d of ['key', 'pad']) { const all = Object.values(binds[d]).flat(); if (new Set(all).size < all.length) binds[d] = copy(DEF[d]); } } catch { }
index();
/** Give an action a new input. If another action had it, the two swap; returns the actions that moved. */
export function assign(dev, act, input) {
  const m = binds[dev], old = m[act], other = [];
  if (dev === 'key') { for (const a in m) if (a !== act && m[a].includes(input)) { other.push(a); m[a] = m[a].filter(c => c !== input); if (!m[a].length) m[a] = [old[0]]; } m[act] = [input]; }
  else { for (const a in m) if (a !== act && m[a] === input) { other.push(a); m[a] = old; } m[act] = input; }
  saveBinds(); return other;
}
export function setCombo(n) { const old = binds.mod, m = binds.pad, other = []; if (n !== old) for (const a in m) if (m[a] === n) { m[a] = old; other.push(a); } else if (m[a] === '+' + n) { m[a] = '+' + old; other.push(a); } binds.mod = n; saveBinds(); return other; }
export function resetBinds() { const { device, names } = binds; Object.assign(binds, copy(DEF), { device, names }); layouts = {}; pads.clear(); cur = null; saveBinds(); }

// ---------- names on screen ----------
const NAMES = { xbox: ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu'], ps: ['✕', '○', '□', '△', 'L1', 'R1', 'L2', 'R2', 'Share', 'Options'], nin: ['B', 'A', 'Y', 'X', 'L', 'R', 'ZL', 'ZR', 'Minus', 'Plus'] };
export const BTN = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'VIEW', 'MENU', 'L3', 'R3', 'UP', 'DOWN', 'LEFT', 'RIGHT', 'HOME', 'PAD'], REST = ['L3', 'R3', 'D-pad up', 'D-pad down', 'D-pad left', 'D-pad right', 'Home'], LAST = { xbox: 'Share', ps: 'Touchpad', nin: 'Capture' };
export const familyOf = id => /xbox|x-box|xinput|045e/i.test(id) ? 'xbox' : /054c|sony|dualsense|dualshock|playstation|wireless controller/i.test(id) ? 'ps' : /057e|nintendo|switch|joy-?con|pro controller/i.test(id) ? 'nin' : 'xbox';
export const FAMILY = { xbox: 'Xbox', ps: 'PlayStation', nin: 'Nintendo' };
export function padName(n, fam = inp.family) { if (n[0] === '+') return padName(binds.mod, fam) + ' + ' + padName(n.slice(1), fam); const i = BTN.indexOf(n); return i < 0 ? 'Button ' + (+n.slice(1) + 1) : i === 17 ? LAST[fam] : i > 9 ? REST[i - 10] : i === 8 && fam === 'ps' && /0ce6|0df2|dualsense/i.test(inp.padName) ? 'Create' : NAMES[fam][i]; }
const KN = { Space: 'Space', Tab: 'Tab', Escape: 'Esc', Enter: 'Enter', Backspace: 'Backspace', CapsLock: 'Caps Lock', ShiftLeft: 'Shift', ShiftRight: 'Right Shift', ArrowUp: 'Up arrow', ArrowDown: 'Down arrow', ArrowLeft: 'Left arrow', ArrowRight: 'Right arrow', Mouse0: 'Left click', Mouse1: 'Middle click', Mouse2: 'Right click', Mouse3: 'Mouse back', Mouse4: 'Mouse forward', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: "'", Backquote: '`', Backslash: '\\', Comma: ',', Period: '.', Slash: '/', IntlBackslash: '<' };
let layoutMap = null; try { navigator.keyboard?.getLayoutMap?.().then(m => { layoutMap = m; }, () => { }); } catch { } // the letters actually printed on the keyboard, where the browser tells
export function keyName(c) { if (KN[c] && !/^(Minus|Equal|Bracket|Semi|Quote|Back[qs]|Comma|Period|Slash|Intl)/.test(c) || c === 'Backspace') return KN[c]; const m = layoutMap?.get(c); return m ? m.toUpperCase() : KN[c] || c.replace(/^Key|^Digit/, '').replace(/^Numpad/, 'Num '); }
export function label(a, dev) {
  const pad = dev ? dev !== 'kb' : inp.pad, fam = dev && pad ? dev : inp.family;
  if (pad) return a === 'move' || a === 'look' ? (a === 'move') !== binds.swap ? 'Left stick' : 'Right stick' : a === 'ok' ? padName('A', fam) : a === 'back' ? padName('B', fam) : a === 'alt' ? padName('X', fam) : a === 'mod' ? padName(binds.mod, fam) : binds.pad[a] ? padName(binds.pad[a], fam) : a;
  if (a === 'move') { const k = ['fwd', 'lft', 'rev', 'rgt'].map(x => keyName(binds.key[x][0])); return k.join(k.every(q => q.length < 2) ? '' : ', '); }
  return a === 'look' ? 'Mouse' : a === 'ok' ? 'Enter' : a === 'back' || a === 'pause' ? 'Esc' : binds.key[a] ? keyName(binds.key[a][0]) : a;
}

// ---------- reading a controller ----------
// A layout says where each button and stick is found: ['b', button], ['a', axis, direction, resting value], ['h', axis, eighth of a turn]; sticks are [axis, sign, resting value].
const lay = (names, st, extra) => { const L = {}; names.forEach((n, i) => { L[n] = ['b', i]; }); ['lx', 'ly', 'rx', 'ry'].forEach((n, i) => { L[n] = [st[i], 1, 0]; }); return Object.assign(L, extra); };
const STD = lay(BTN, [0, 1, 2, 3]), HAT = { UP: ['h', 9, 0], RIGHT: ['h', 9, 2], DOWN: ['h', 9, 4], LEFT: ['h', 9, 6] };
function guess(g, split) { // best guess for a controller the browser has no layout for
  const id = g.id.toLowerCase(), n = g.buttons.length, A = g.axes.length, fox = /^[0-9a-f]{3,4}-[0-9a-f]{3,4}-/.test(id) && n > 12;
  const dpad = A > 9 ? HAT : fox ? { UP: ['b', n - 4], DOWN: ['b', n - 3], LEFT: ['b', n - 2], RIGHT: ['b', n - 1] } : A > 7 ? { UP: ['a', 7, -1, 0], DOWN: ['a', 7, 1, 0], LEFT: ['a', 6, -1, 0], RIGHT: ['a', 6, 1, 0] } : {};
  if (split || /xbox|x-box|xinput|045e/.test(id)) return lay(['A', 'B', 'X', 'Y', 'LB', 'RB', 'VIEW', 'MENU', 'L3', 'R3', 'HOME'], [0, 1, 3, 4], { ...(split ? { LT: ['a', 2, 1, -1], RT: ['a', 5, 1, -1] } : { LT: ['a', 2, 1, 0], RT: ['a', 2, -1, 0] }), ...dpad });
  const face = familyOf(id) === 'nin' ? ['A', 'B', 'X', 'Y'] : ['X', 'A', 'B', 'Y']; return lay([...face, 'LB', 'RB', 'LT', 'RT', 'VIEW', 'MENU', 'L3', 'R3', 'HOME', 'PAD'].slice(0, fox ? n - 4 : 14), A < 6 ? [0, 1, 2, 3] : [0, 1, 2, 5], dpad);
}
const pushed = q => !!q && (q.pressed || q.value > .35);
/** how far a trigger is pulled, 0..1; a controller that only knows on and off gives 0 or 1 */
const pull = n => { const t = cur?.L[n]; if (!t || !cur.free[n]) return 0; if (t[0] === 'b') { const q = cur.g.buttons[t[1]]; return q ? clamp(q.value || (q.pressed ? 1 : 0)) : 0; } if (t[0] === 'a') return clamp((((cur.g.axes[t[1]] ?? t[3]) - t[3]) * t[2] / (1 - t[3] * t[2]) - .04) / .94); return cur.on.has(n) ? 1 : 0; };
/** Position of a D-pad that reports as one axis: 0 up, 2 right, 4 down, 6 left, -1 let go */
export const hatPos = v => { const p = (v + 1) * 3.5, r = Math.round(p); return r >= 0 && r < 8 && Math.abs(p - r) < .13 ? r : -1; };
function isDown(g, t) { if (t[0] === 'b') return pushed(g.buttons[t[1]]); const v = g.axes[t[1]] ?? 0; if (t[0] === 'a') return (v - t[3]) * t[2] > .5; const p = hatPos(v); return p >= 0 && [0, 1, 7].includes((p - t[2] + 8) % 8); }
const round = (x, y) => { const m = hypot(x, y), d = inp.dead; if (m <= d) return [0, 0]; const k = clamp((m - d) / (.96 - d)) ** 1.6 / m; return [x * k, y * k]; };
let T = 0, real = 0, cur = null, blocked = false, lastHit = -9, lastTurn = -9, lastPush = -9; const pads = new Map(), idOf = g => g.index + '|' + g.id;
const list = () => { try { const l = [...(navigator.getGamepads?.() || [])].filter(g => g && g.connected && (g.mapping === 'standard' || g.buttons.length > 3)); blocked = false; return l; } catch { blocked = true; return []; } };
export const padApi = () => { list(); let ok = true; try { ok = document.featurePolicy?.allowsFeature?.('gamepad') ?? true; } catch { } return !!navigator.getGamepads && !blocked && ok; };
function track(g, dt) { // follow one controller: s.on = what is held, s.hit = something was just pressed, s.push = a stick was just moved well away from where it was
  let s = pads.get(idOf(g)); if (!s) pads.set(idOf(g), s = { id: g.id, first: [...g.axes], last: [...g.axes], still: [], moved: [], free: {}, on: new Set(), anc: [0, 0, 0, 0], slow: [0, 0, 0, 0], turn: [-9, -9, -9, -9], ax: [0, 0, 0, 0], hitT: -9, twin: 0, mute: false, up: [], was: [], woke: g.mapping === 'standard' && g.buttons.some(pushed) });
  s.g = g; s.hit = s.push = false; g.axes.forEach((x, i) => { if (Math.abs(x - s.first[i]) > .08) s.moved[i] = true; if (Math.abs(x - s.last[i]) > .02) { s.last[i] = x; s.still[i] = T; } });
  const rest = i => s.last[i] < -.98 && T - (s.still[i] || 0) > .3, split = s.split ||= g.mapping !== 'standard' && g.axes.length > 5 && rest(2) && rest(5);
  if (s.of !== (layouts[g.id] || split)) { s.of = layouts[g.id] || split; s.L = layouts[g.id]?.L || (g.mapping === 'standard' ? STD : guess(g, split)); s.known = !!layouts[g.id] || g.mapping === 'standard'; s.rank = layouts[g.id] ? 4 : g.mapping !== 'standard' ? 1 : /xinput|xbox/i.test(g.id) ? 3 : 2; const named = new Set(Object.values(s.L).filter(t => t[0] === 'b').map(t => t[1])); s.extra = g.buttons.map((_, i) => i).filter(i => !named.has(i)); s.free = {}; }
  const on = new Set(), look = (n, d) => { if (!d) s.free[n] = true; else if (s.free[n]) { on.add(n); if (!s.on.has(n)) s.hit = true; } }; // anything already down when the controller appears waits until it has been let go once
  for (const n in s.L) if (n < 'a') look(n, isDown(g, s.L[n])); for (const i of s.extra) look('B' + i, pushed(g.buttons[i])); s.on = on; g.buttons.forEach((q, i) => { s.was[i] = pushed(q); if (!s.was[i]) s.up[i] = true; }); if (s.hit) s.hitT = T;
  const v = ['lx', 'ly', 'rx', 'ry'].map((n, i) => { const t = s.L[n]; if (!t || !s.moved[t[0]]) return 0; const d = (g.axes[t[0]] ?? 0) - t[2], x = clamp(d * t[1] / (1 - Math.sign(d) * t[2]), -1, 1); if (Math.abs(x) < .3) s.anc[i] = x; else if (Math.abs(x) > .4 && Math.abs(x - s.anc[i]) > .35) { s.anc[i] = x; s.push = true; } if (Math.abs(x - s.slow[i]) > .12) s.turn[i] = T; s.slow[i] += (x - s.slow[i]) * Math.min(1, dt * 10); return x; });
  s.raw = v; s.ax = [...round(v[0], v[1]), ...round(v[2], v[3])]; return s;
}
function readPads(dt) { // one controller is in charge: the last one a button was pressed on. The same press arriving from two (a real one and a copy made by a helper program) keeps the better of them.
  const live = list().map(g => track(g, dt)); for (const k of pads.keys()) if (!live.some(s => idOf(s.g) === k)) pads.delete(k); if (cur && !live.includes(cur)) { if (inp.pad) inp.lostPad = true; cur = null; for (const s of live) s.mute = false; }
  let c = null; for (const s of live) { if (!s.mute && (s.hit || s.push && (s === cur || s.rank > 1) || s.woke && !cur) && (!c || s.rank > c.rank || s === cur && s.rank === c.rank)) c = s; }
  for (const s of live) s.woke = false; if (cur) for (const s of live) if (s !== cur && s.hit && !s.mute && T - cur.hitT < .12) { const lose = s.rank > cur.rank ? cur : s; if (++lose.twin > 1) lose.mute = true; if (lose === s) c = cur.hit || cur.push ? cur : null; else { c = s; break; } }
  if (c) cur = c; if (cur) { if (cur.hit) lastHit = T; cur.raw.forEach((x, i) => { if (Math.abs(x) > .25 && T - cur.turn[i] < .1) lastTurn = T; if (Math.abs(x) > .3 && T - cur.turn[i] < 6) lastPush = T; }); inp.padName = cur.id; inp.family = binds.names === 'auto' ? familyOf(cur.id) : binds.names; inp.unknown = !cur.known; }
}
/** The controller in use, for the Controls screen */
export const padNow = () => cur && { id: cur.id, on: cur.on, raw: cur.raw, known: cur.known, own: !!layouts[cur.id] && !layouts[cur.id].asIs, count: list().length };
export function setLayout(id, L) { layouts[id] = { L }; saveBinds(); } export const keepLayout = () => { if (cur) { layouts[cur.id] = { L: cur.L, asIs: true }; saveBinds(); } };
export const padList = list, padKey = idOf, padPushed = pushed; export function usePad(g) { const s = pads.get(idOf(g)); if (s) { s.mute = false; cur = s; } }

// ---------- keyboard and mouse ----------
// Steam, DS4Windows and similar programs turn a controller into a second mouse and keyboard. A key, click or mouse move that comes at the same moment as something on the controller is such a copy, and is dropped.
const keys = new Set(), taps = new Set(), late = [], echoes = []; let dx = 0, dy = 0, drift = 0, prev = {}, refused = false, rawMouse = false, lostAt = -1, swallow = -9, cap = null;
const clock = () => T + clamp((performance.now() - real) / 1000, 0, .1);
const echoed = () => { if (T - (echoes.at(-1) ?? -9) < .12) return; echoes.push(T); if (echoes.length > 4) echoes.shift(); if (echoes.length > 3 && T - echoes[0] < 40) inp.echo = true; };
function copied() { if (binds.device === 'kb') return false; if (clock() - Math.max(lastHit, lastTurn) < .15) return true; return list().some(g => { const s = pads.get(idOf(g)); return g.buttons.some((q, i) => pushed(q) && (!s || !s.was[i] && s.up[i])); }); } // looks at the controller as it is this instant, not as it was last frame
const inField = e => /INPUT|SELECT|TEXTAREA/.test(e.target?.tagName || ''), stop = e => { e.preventDefault(); e.stopImmediatePropagation(); };
const NOKEY = /^(Control|Alt|Meta|OS|F\d|PrintScreen|ContextMenu|Fn)/;
addEventListener('keydown', e => {
  if (cap?.dev === 'key') { stop(e); if (e.repeat) return; if (e.code === 'Escape') done(null); else if (NOKEY.test(e.code) || !e.code) cap.f({ bad: 'key' }); else { latch.set('k' + e.code, null); swallow = T + .3; done(e.code); } return; }
  if (cap && e.code === 'Escape') { stop(e); return done(null); }
  if (copied()) { stop(e); if (!e.repeat) echoed(); return; }
  if (inField(e)) return; if (e.code in keyMap || e.code in MENU.key) { if (!(menu.open && /^(Enter|Space|Tab)$/.test(e.code) && e.target !== document.body)) e.preventDefault(); }
  if (e.repeat) return; if (pads.size && /^(pause|tree)$/.test(keyMap[e.code])) late.push([e.code, T]); else { keys.add(e.code); taps.add(e.code); } // with a controller around, Esc waits a moment to see whether it was only a copy of a button
}, true);
addEventListener('keyup', e => { keys.delete(e.code); if (cap?.dev === 'key') stop(e); }, true); addEventListener('blur', () => { keys.clear(); if (inp.pad && !menu.open) inp.lostLock = true; });
addEventListener('mousedown', e => {
  if (cap?.dev === 'key') { stop(e); latch.set('kMouse' + e.button, null); swallow = T + .3; return done('Mouse' + e.button); } if (cap && cap.dev !== 'raw') { swallow = T + .5; stop(e); return done(null); }
  if (e.button > 2) e.preventDefault(); if (e.isTrusted && menu.open && copied()) { stop(e); echoed(); return; } if (e.target !== canvas) return; e.preventDefault(); if (!menu.open && !inp.locked) lock(); if (copied()) return echoed(); keys.add('Mouse' + e.button); taps.add('Mouse' + e.button);
}, true);
addEventListener('mouseup', e => { keys.delete('Mouse' + e.button); if (e.button > 2) e.preventDefault(); }, true); addEventListener('auxclick', e => { if (e.button > 2) e.preventDefault(); }, true); addEventListener('contextmenu', e => e.preventDefault());
addEventListener('click', e => { if (e.isTrusted && (clock() < swallow || menu.open && copied())) stop(e); }, true);
// While the controller is in use the mouse has to move a little before it takes over, and at once if it pulls against the stick: a copy always follows the stick, and a stuck stick must never hold the camera.
// Without raw input some Windows browsers report the pointer being put back in the middle as one big move the other way: drop that single move.
const avg = [0, 0], cut = [false, false], clean = (v, i) => { v = clamp(v, -400, 400); if (!rawMouse && !cut[i] && Math.abs(v) > 70 && v * avg[i] < 0 && Math.abs(v) > Math.abs(avg[i]) * 4) { cut[i] = true; return 0; } cut[i] = false; avg[i] = avg[i] * .7 + v * .3; return v; };
addEventListener('mousemove', e => { if (!(inp.locked || refused || keys.has('Mouse0') || keys.has('Mouse2'))) return; const x = clean(e.movementX || 0, 0), y = clean(e.movementY || 0, 1), n = Math.abs(x) + Math.abs(y);
  if (inp.pad) { if (binds.device === 'pad' && cur) return; const [lx, ly, rx, ry] = cur?.raw || [0, 0, 0, 0], against = binds.swap ? x * lx + y * ly < -1 : x * rx + y * ry < -1; if (clock() - Math.max(lastHit, against ? -9 : lastPush) < .4) { if (n > 3 && !against) echoed(); return; } drift += n; if (drift < 60) return; } dx += x; dy += y; });
export function lock() { const plain = () => { rawMouse = false; try { canvas.requestPointerLock()?.catch?.(() => { refused = true; }); } catch { refused = true; } }; try { const r = canvas.requestPointerLock?.({ unadjustedMovement: true }); rawMouse = false; r?.then?.(() => { rawMouse = true; }, plain); } catch { plain(); } }
export const unlock = () => { try { document.exitPointerLock?.(); } catch { } };
document.addEventListener('pointerlockchange', () => { const was = inp.locked; inp.locked = document.pointerLockElement === canvas; if (inp.locked) { refused = false; if (menu.open) unlock(); } if (was && !inp.locked && !menu.open) lostAt = T; });

// ---------- choosing a new button ----------
/** Wait for the next input. dev: 'key', 'pad' (one button, or the combo button and one), 'mod' (any one button), 'stick'; 'raw' only keeps the menus still. f gets the input, null if given up, or {bad} for one that can't be used. */
export function listen(dev, f) { cap = { dev, f, t: 0, free: false, mod: false }; } export const listening = () => !!cap;
export const done = x => { const c = cap; if (!c) return; cap = null; if (cur) for (const n of cur.on) latch.set('p' + n, null); c.f(x); };
function capture(dt) {
  const c = cap; if (c.dev === 'raw') return; c.t += dt; if (c.t > 10) return done(null); if (c.dev === 'key') return; if (!cur) { c.free = true; return; }
  if (c.dev === 'stick') { const [a, b, d, e] = cur.raw, l = hypot(a, b), r = hypot(d, e); if (l < .3 && r < .3) c.free = true; else if (c.free && Math.max(l, r) > .65) done(l > r ? 'left' : 'right'); return; }
  const on = [...cur.on].filter(n => n !== 'HOME'); if (!on.length && !c.mod) { c.free = true; return; } if (!c.free) return; if (c.dev === 'mod') return done(on[0]);
  const m = on.includes(binds.mod), n = on.find(q => q !== binds.mod); if (n) done((m ? '+' : '') + n); else if (m) c.mod = true; else { c.mod = false; c.f({ bad: 'mod' }); }
}

// ---------- once a frame ----------
let wasOpen = false, run = 0, run0 = false; const latch = new Map(); // what each held input means, fixed at the moment it was pressed
export function pollInput(dt) {
  T += dt; real = performance.now(); const h = {}; for (const a of ACTIONS) h[a] = false; inp.lx = inp.ly = inp.mx = inp.my = inp.gas = inp.brake = 0; readPads(dt);
  const open = menu.open, force = binds.device; if (open !== wasOpen) { wasOpen = open; for (const k of latch.keys()) latch.set(k, null); run = 0; } // anything held across a menu change is ignored until released
  while (late.length && T - late[0][1] > .07) { const [c, t] = late.shift(); if (lastHit > t - .16) echoed(); else if (force === 'pad' && cur) h[(open ? MENU.key : keyMap)[c]] = true; else taps.add(c); }
  if (lostAt >= 0 && T - lostAt > .07) { if (!inp.pad && lastHit < lostAt - .16) inp.lostLock = true; lostAt = -1; }
  if (cap) { capture(dt); taps.clear(); dx = dy = 0; return finish(h, dt); }
  // whose turn is it?
  if (force === 'kb' || !cur) inp.pad = false; else if (force === 'pad' || cur.hit || cur.push) { if (taps.size && (cur.hit || cur.push)) echoed(); inp.pad = true; keys.clear(); taps.clear(); dx = dy = drift = 0; } else if (taps.size || drift >= 60) { inp.pad = false; drift = 0; }
  drift = Math.max(0, drift - 90 * dt); const down = new Set(), hold = (id, act) => { down.add(id); if (!latch.has(id)) latch.set(id, act || null); };
  if (!inp.pad) {
    for (const c of new Set([...keys, ...taps])) hold('k' + c, open ? MENU.key[c] || (/^(bag|map|item)$/.test(keyMap[c]) ? keyMap[c] : null) : keyMap[c]); // a tap shorter than a frame still counts
    const d = a => binds.key[a].some(c => keys.has(c)) ? 1 : 0, x = d('rgt') - d('lft'), y = d('fwd') - d('rev'), l = hypot(x, y); if (l) { inp.lx = x / l; inp.ly = y / l; } if (inp.drive) { inp.lx = x; inp.gas = d('fwd'); inp.brake = d('rev'); }
    inp.mx = dx * .0022 * inp.sens; inp.my = dy * .0022 * inp.sens;
  } else {
    const a = cur.ax, [X, Y, RX, RY] = binds.swap && !open ? [a[2], a[3], a[0], a[1]] : a, m = cur.on.has(binds.mod); inp.lx = X; inp.ly = -Y; if (inp.drive && !open) { inp.gas = pull('RT'); inp.brake = pull('LT'); } inp.mx = RX * 3.3 * dt * inp.sens; inp.my = RY * 2.3 * dt * inp.sens;
    for (const n of cur.on) hold('p' + n, open ? MENU.pad[n] : n === binds.mod ? null : m && padMap['+' + n] || padMap[n]);
    if (open) { if (Y < -.4) h.up = true; if (Y > .4) h.down = true; if (X < -.4) h.left = true; if (X > .4) h.right = true; }
  }
  taps.clear(); dx = dy = 0; let click = false;
  for (const [id, act] of latch) if (!down.has(id)) latch.delete(id); else if (act === 'sprint' && id[0] === 'p') click = true; else if (act) h[act] = true;
  if (inp.drive) { run = 0; h.sprint ||= click; } else if (click && !run0) run = !run; run0 = click; if (hypot(inp.lx, inp.ly) < .25) run = 0; if (run) h.sprint = true; // on a controller, one click keeps you sprinting until the stick is let go
  if (inp.invert) inp.my *= -1; finish(h, dt);
}
function finish(h, dt) { for (const a of ACTIONS) { inp.p[a] = h[a] && !prev[a]; inp.r[a] = !h[a] && prev[a]; inp.heldT[a] = h[a] ? (inp.heldT[a] || 0) + dt : inp.r[a] ? inp.heldT[a] : 0; } inp.h = h; prev = h; }
/** Which keys and mouse buttons are down, for the Controls screen */
export const keysDown = keys;
export function rumble(s, w, ms) { if (!cur || !inp.pad || !inp.rumbleOn) return; try { cur.g.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: clamp(s), weakMagnitude: clamp(w) })?.catch?.(() => { }); } catch { } }
