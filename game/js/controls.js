// The Controls screen: what every key and button does, changing any of them, and setting up a controller the browser gets wrong
import { hypot } from './num.js';
import { inp, binds, assign, setCombo, resetBinds, saveBinds, label, keyName, padName, FAMILY, familyOf, listen, listening, done, padNow, padApi, padList, padKey, padPushed, hatPos, setLayout, keepLayout, usePad, keysDown } from './input.js';
const $ = id => document.getElementById(id), make = (tag, text, cls) => { const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; };
const ROWS = [['Move', 'move'], ['Look', 'look'], ['Jump. Again in the air: fire burst', 'jump'], ['Sprint. On a wall: wall run. Flying: afterburner', 'sprint'], ['Dodge. In the air: fire dash', 'dodge'], ['Jet flight on or off', 'fly'], ['Phoenix Wings on or off', 'wings'], ['Cinder Step to the marked point or enemy', 'step'], ['Flame Slide (hold)', 'slide'], ['Fire Geyser', 'geyser'], ['Light attack', 'light'], ['Heavy attack, launcher. High up: Meteor Dive', 'heavy'], ['Fire lash', 'lash'], ['Fireball. Hold to aim, release to throw', 'shoot'], ['Flamethrower (hold)', 'flame'], ['Cinder bomb', 'grenade'], ['Absorb nearby fire (hold)', 'drain'], ['Supernova', 'ult'], ['Get in, open, take, talk, buy', 'use'], ['Satchel', 'bag'], ['Use what is in your hand', 'item'], ['Map', 'map'], ['Combo button: hold it, then press another', 'mod'], ['Skill tree', 'tree'], ['Pause', 'pause']];
const SHORT = { move: 'Moving', look: 'Looking', fwd: 'Move forward', lft: 'Move left', rev: 'Move back', rgt: 'Move right', jump: 'Jump', sprint: 'Sprint', dodge: 'Dodge', fly: 'Jet flight', wings: 'Phoenix Wings', step: 'Cinder Step', slide: 'Flame Slide', geyser: 'Fire Geyser', light: 'Light attack', heavy: 'Heavy attack', lash: 'Fire lash', shoot: 'Fireball', flame: 'Flamethrower', grenade: 'Cinder bomb', drain: 'Absorb fire', ult: 'Supernova', use: 'Get in or take', bag: 'Satchel', item: 'Use the item in hand', map: 'Map', mod: 'The combo button', tree: 'Skill tree', pause: 'Pause' };

// ---------- picture of the controller ----------
const NS = 'http://www.w3.org/2000/svg', svg = (tag, at, ...kids) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); e.append(...kids); return e; };
function picture(fam) {
  const R = 'translate(320 0) scale(-1 1)', part = (b, tag, at, x, y, txt) => { const g = svg('g', { 'data-b': b }, svg(tag, at)); if (txt) g.append(svg('text', { x, y }, txt)); return g; }, round = (b, x, y, r, txt) => part(b, 'circle', { cx: x, cy: y, r }, x, y + 4.6, txt);
  const [sx, sy, dx, dy] = fam === 'ps' ? [124, 128, 91, 88] : [91, 88, 124, 128], F = (b, x, y) => round(b, x, y, 11.5, padName(b, fam)), D = (b, x, y, w, h) => part(b, 'rect', { x: dx + x, y: dy + y, width: w, height: h, rx: 2.5 });
  const LT = 'M73 27C79 9 104 5 115 11L119 28C105 22 88 23 75 32Z', LB = 'M64 42C77 31 106 29 123 37L121 46C102 40 82 42 66 51Z';
  const e = svg('svg', { viewBox: '0 0 320 214', role: 'img', 'aria-label': 'Your controller. Parts light up as you press them.' }, svg('path', { class: 'body', d: 'M92 48C66 45 51 56 43 86L21 160C14 185 26 203 44 203C61 203 71 191 85 173C95 159 104 153 118 153L202 153C216 153 225 159 235 173C249 191 259 203 276 203C294 203 306 185 299 160L277 86C269 56 254 45 228 48C206 50 196 55 160 55C124 55 114 50 92 48Z' }),
    part('LT', 'path', { d: LT }), part('LB', 'path', { d: LB }), part('RT', 'path', { d: LT, transform: R }), part('RB', 'path', { d: LB, transform: R }), svg('circle', { class: 'ring', cx: sx, cy: sy, r: 22 }), svg('circle', { class: 'ring', cx: 196, cy: 128, r: 22 }), round('L3', sx, sy, 14), round('R3', 196, 128, 14),
    D('UP', -6, -20, 12, 15), D('DOWN', -6, 5, 12, 15), D('LEFT', -20, -6, 15, 12), D('RIGHT', 5, -6, 15, 12), F('A', 229, 110), F('B', 251, 88), F('X', 207, 88), F('Y', 229, 66), round('VIEW', 141, 86, 6.5), round('MENU', 179, 86, 6.5), round('HOME', 160, 70, 6)); return e;
}
const draws = new Map(); // element -> what it shows now, so the page is touched only when something changes
function paint(id, on, raw, ask) {
  const host = $(id), fam = inp.family, now = draws.get(host) || {}; if (now.fam !== fam) { host.replaceChildren(picture(fam)); draws.set(host, { fam, key: '' }); }
  const d = draws.get(host), S = raw.map(v => Math.round(v * 9)), key = [...on].join() + '|' + S + '|' + ask; if (d.key === key) return; d.key = key;
  for (const g of host.querySelectorAll('[data-b]')) { const b = g.dataset.b, st = b === 'L3' ? 0 : b === 'R3' ? 2 : -1; g.classList.toggle('lit', on.has(b)); const pull = ask && st >= 0 && ask[0] === (st ? 'r' : 'l') && ask < 'a' === false; g.classList.toggle('ask', ask === b || !!pull); if (st >= 0) g.style.transform = pull ? ask[1] === 'y' ? 'translate(0,-9px)' : 'translate(9px,0)' : `translate(${S[st]}px,${S[st + 1]}px)`; }
}

// ---------- the list of controls ----------
export const tidy = id => id.replace(/\(.*$/, '').replace(/^[0-9a-f]{3,4}-[0-9a-f]{3,4}-/i, '').trim() || 'Controller';
export function padStatus(short) {
  if (!padApi()) return 'This browser is not letting the game read controllers.'; if (binds.device === 'kb') return 'Controllers are switched off in Controls.'; const n = padNow(); if (!n) return 'To use a controller, connect it and press any button on it.';
  if (short) return `Controller: ${tidy(n.id)}.${n.known ? '' : ' Its layout is unknown: open Controls to set it up.'}`;
  return `${tidy(n.id)}. ${n.own ? 'Using the setup you made.' : n.known ? 'Layout recognised.' : 'The browser does not know its layout, so buttons may be mixed up. Set it up below.'}${n.count > 1 ? ` ${n.count} controllers are connected: press a button on the one you want.` : ''}${inp.echo ? ' Another program, often Steam or DS4Windows, is also turning it into a mouse and keyboard. The game ignores that copy.' : ''}`;
}
const HOW = 'Choose a button to change it. If the new one is taken, the two swap.'; let note = HOW, noteT = 0; const say = (t, hold = 9) => { note = t; noteT = hold; $('bindSay').textContent = t; };
const chip = (dev, act, text) => { const b = make('button', '', 'chip'); b.type = 'button'; b.dataset.dev = dev; b.dataset.act = act; b.append(make('kbd', text)); b.setAttribute('aria-label', `${SHORT[act]}, ${dev === 'key' ? 'keyboard' : 'controller'}: ${text}. Change`); b.addEventListener('click', () => change(b)); return b; };
export function drawControls() {
  const fam = inp.family; shown = fam + inp.padName; $('hpad').textContent = FAMILY[fam]; $('cd').value = binds.device; $('cn').value = binds.names;
  $('hrows').replaceChildren(...ROWS.map(([name, act]) => { const r = make('tr'), th = make('th', name), k = make('td'), p = make('td'); th.scope = 'row'; r.dataset.act = act;
    if (act === 'move') for (const a of ['fwd', 'lft', 'rev', 'rgt']) k.append(chip('key', a, keyName(binds.key[a][0]))); else if (act === 'look') k.append(make('kbd', 'Mouse')); else if (act !== 'mod') { if (act === 'pause') k.append(make('kbd', 'Esc')); k.append(chip('key', act, keyName(binds.key[act][0]))); }
    p.append(act === 'move' || act === 'look' ? chip('stick', act, label(act, fam)) : act === 'mod' ? chip('mod', act, padName(binds.mod)) : chip('pad', act, padName(binds.pad[act]))); r.append(th, k, p); return r; }));
}
const find = (dev, act) => document.querySelector(`#hrows .chip[data-dev="${dev}"][data-act="${act}"]`);
function change(b) {
  const { dev, act } = b.dataset, kb = dev === 'key'; if (listening()) return; if (!kb && !padApi()) return say('This browser is not letting the game read controllers.');
  b.classList.add('wait'); b.firstChild.textContent = kb ? 'Press a key' : dev === 'stick' ? 'Move a stick' : 'Press a button'; say(kb ? `Press a key or mouse button for ${SHORT[act].toLowerCase()}. Esc cancels.` : dev === 'stick' ? 'Push the stick you want to use. Esc cancels.' : dev === 'mod' ? 'Press the button to hold for combos. Esc cancels.' : `Press the button for ${SHORT[act].toLowerCase()}, or hold ${padName(binds.mod)} and press one. Esc cancels.`, 99);
  listen(dev, x => {
    if (x?.bad === 'mod') return say(`${padName(binds.mod)} is the combo button. Hold it and press another button, or press a different one.`, 99); if (x?.bad) return say('That key can set off a shortcut in the browser. Pick another one.', 99);
    let other = []; const stick = dev === 'stick'; if (x) { if (kb) other = assign('key', act, x); else if (stick) { binds.swap = (act === 'move') === (x === 'right'); saveBinds(); } else other = dev === 'mod' ? setCombo(x) : assign('pad', act, x); }
    drawControls(); const n = find(dev, act); n?.focus({ preventScroll: true }); if (!x) return say(HOW, 0); n.closest('tr').classList.add('new');
    const name = a => kb ? keyName(binds.key[a][0]) : padName(binds.pad[a]); if (stick) { find('stick', act === 'move' ? 'look' : 'move').closest('tr').classList.add('new'); return say(`${SHORT[act]} is now on the ${x} stick.`); }
    for (const o of other) find(kb ? 'key' : 'pad', o)?.closest('tr').classList.add('new'); say(`${SHORT[act]} is now ${dev === 'mod' ? padName(binds.mod) : name(act)}.${other.map(o => ` ${SHORT[o]} moved to ${name(o)}.`).join('')}`);
  });
}
let shown = '';
export function tickControls(dt) { // light up whatever is being pressed
  const n = padNow(), on = n && binds.device !== 'kb' ? n.on : new Set(), raw = n && binds.device !== 'kb' ? n.raw : [0, 0, 0, 0]; paint('padPic', on, raw); if (!listening() && shown !== inp.family + inp.padName) drawControls();
  const s = padStatus(); if ($('padSay').textContent !== s) $('padSay').textContent = s; if (noteT > 0 && !listening() && (noteT -= dt) <= 0) say(HOW, 0);
  const m = on.has(binds.mod); for (const c of document.querySelectorAll('#hrows .chip')) { const { dev, act } = c.dataset, b = binds.pad[act]; c.classList.toggle('lit', !listening() && (dev === 'key' ? binds.key[act].some(k => keysDown.has(k)) : dev === 'mod' ? m : dev === 'pad' ? b[0] === '+' ? m && on.has(b.slice(1)) : on.has(b) && !(m && Object.values(binds.pad).includes('+' + b)) : hypot(...((act === 'move') !== binds.swap ? raw.slice(0, 2) : raw.slice(2))) > .3)); }
}

// ---------- step by step setup ----------
const STEPS = [['A', 'Press the bottom face button', 'A on Xbox, ✕ on PlayStation, B on Nintendo'], ['B', 'Press the right face button', 'B, ○ or A'], ['X', 'Press the left face button', 'X, □ or Y'], ['Y', 'Press the top face button', 'Y, △ or X'], ['LB', 'Press the left shoulder button', 'LB, L1 or L'], ['RB', 'Press the right shoulder button', 'RB, R1 or R'], ['LT', 'Pull the left trigger', 'LT, L2 or ZL'], ['RT', 'Pull the right trigger', 'RT, R2 or ZR'],
  ['VIEW', 'Press the small button left of the middle', 'View, Share, Create or Minus'], ['MENU', 'Press the small button right of the middle', 'Menu, Options or Plus'], ['L3', 'Click the left stick in', 'Press it down like a button'], ['R3', 'Click the right stick in', 'Press it down like a button'], ['UP', 'Press up on the D-pad', ''], ['DOWN', 'Press down on the D-pad', ''], ['LEFT', 'Press left on the D-pad', ''], ['RIGHT', 'Press right on the D-pad', ''],
  ['ly', 'Push the left stick up', 'All the way, then let go'], ['lx', 'Push the left stick right', 'All the way, then let go'], ['ry', 'Push the right stick up', 'All the way, then let go'], ['rx', 'Push the right stick right', 'All the way, then let go']];
let W = null; const ask = (t, s = '') => { if ($('askT').textContent !== t) $('askT').textContent = t; if ($('askS').textContent !== s) $('askS').textContent = s; };
export const setupBusy = () => !!W && W.phase !== 'try';
export function startSetup(onLeave) {
  const gs = padList(), n = padNow(); W = { phase: 'pick', i: 0, L: {}, got: {}, skip: new Set(), t: 0, leave: onLeave, note: '', seen: new Map(gs.map(g => [padKey(g), g.buttons.map(padPushed)])), unknown: n && !n.known }; if (gs.length === 1) take(gs[0]); listen('raw', x => { if (x === null && W) { const f = W.leave; stopSetup(); f(); } }); buttons();
}
function take(g) { W.key = padKey(g); W.id = g.id; W.phase = 'rest'; W.t = 0; W.last = [...g.axes]; usePad(g); }
export function stopSetup() { W = null; if (listening()) done(null); }
const buttons = () => { const p = W?.phase; $('askSkip').hidden = p !== 'ask'; $('askAgain').hidden = p === 'pick'; $('askKeep').hidden = !(W?.unknown && p !== 'try'); $('askOk').hidden = p !== 'try'; $('askOff').hidden = p === 'try'; };
const setupAction = { skip() { if (W?.phase === 'ask') { W.L[STEPS[W.i][0]] = null; next(); } }, again() { const f = W?.leave; stopSetup(); if (f) startSetup(f); }, keep() { const f = W?.leave; stopSetup(); keepLayout(); f?.(); } };
function next() { W.got = {}; W.note = ''; if (++W.i < STEPS.length) return; for (const k in W.L) if (!W.L[k]) delete W.L[k]; setLayout(W.id, W.L); W.phase = 'try'; done('ok'); buttons(); $('askOk').focus({ preventScroll: true }); }
const same = (a, b) => a && b && a[0] === b[0] && a[1] === b[1] && (a[0] === 'b' || a[2] === b[2]);
export function tickSetup(dt) {
  if (!W) return; const gs = padList(), none = new Set(), still = [0, 0, 0, 0]; W.t += dt; $('askBar').style.setProperty('--p', W.phase === 'try' ? 1 : W.i / STEPS.length);
  if (W.phase === 'pick') { paint('askPic', none, still); ask(padApi() ? 'Press any button on your controller' : 'No access to controllers', padApi() ? (gs.length > 1 ? 'Several are connected. The one you press is the one you set up.' : 'Connect it first, by cable or Bluetooth.') : 'This browser is not letting the game read them. Try Chrome or Edge.');
    for (const g of gs) { const k = padKey(g), was = W.seen.get(k) || []; if (g.buttons.some((q, i) => padPushed(q) && !was[i])) { take(g); buttons(); break; } W.seen.set(k, g.buttons.map((q, i) => padPushed(q) && !!was[i])); } return; }
  if (W.phase === 'try') { const n = padNow(); paint('askPic', n ? n.on : none, n ? n.raw : still); ask('All set', 'Press things and watch them light up. If something is wrong, start over.'); return; }
  const g = gs.find(q => padKey(q) === W.key); if (!g) { ask('The controller disconnected', 'Connect it again and press any button.'); W.phase = 'pick'; W.i = 0; W.L = {}; W.seen = new Map(); return; }
  if (W.phase === 'rest') { // learn what "not touched" looks like: some triggers rest at the far end of their range
    ask('Let go of everything', 'The game is checking how the controller rests.'); paint('askPic', none, still); const held = g.buttons.map((q, i) => padPushed(q) ? i : -1).filter(i => i >= 0); if (g.axes.some((v, i) => Math.abs(v - W.last[i]) > .04) || held.length && W.t < 2.5) { if (!held.length) W.t = 0; W.last = [...g.axes]; if (W.t > 2.4 && !held.length) W.t = 0; return; }
    if (W.t < .4) return; W.skip = new Set(held); W.rest = [...g.axes]; W.phase = 'ask'; W.got = {}; buttons(); return; }
  const [name, title, hint] = STEPS[W.i], stick = name >= 'a', q = W.got; let active = false;
  if (!stick) g.buttons.forEach((x, i) => { if (padPushed(x) && !W.skip.has(i)) { active = true; q.b ??= i; } });
  g.axes.forEach((v, i) => { const r = W.rest[i]; if (Math.abs(r) > 1.01) { const p = hatPos(v); if (p >= 0 && !stick) { active = true; if (!q.h || q.h[2] % 2) q.h = ['h', i, p]; } return; } const d = v - r; if (Math.abs(d) > .5) { active = true; if (Math.abs(d) > Math.abs(q.d || 0) + (q.a ? .3 : 0)) { q.d = d; q.a = ['a', i, Math.sign(d), Math.abs(r) < .1 ? 0 : r]; } } else if (Math.abs(d) > .25 && q.a) active = true; });
  const got = stick ? q.a : q.b !== undefined ? ['b', q.b] : q.h || q.a; paint('askPic', got ? new Set([stick ? (name[0] === 'l' ? 'L3' : 'R3') : name]) : none, still, got ? '' : name); ask(got && active ? 'Got it. Let go' : title, W.note || hint);
  if (!got || active) return; let dup = null; // decide once it has been let go, so a trigger that reports twice counts as its button
  for (const k in W.L) { const o = W.L[k]; if (!o) continue; if (stick ? k >= 'a' && o[0] === got[1] : k < 'a' && same(o, got)) dup = k; }
  if (dup) { W.got = {}; W.note = `That was the same one as before (${STEPS.find(s => s[0] === dup)[1].replace(/^(Press|Pull|Click|Push) /, '')}). Try again, or skip this one.`; return; }
  W.L[name] = stick ? [got[1], name[1] === 'y' ? -got[2] : got[2], got[3]] : got; next();
}
export function initControls(show, tick) {
  $('cd').addEventListener('change', e => { binds.device = e.target.value; saveBinds(); drawControls(); }); $('cn').addEventListener('change', e => { binds.names = e.target.value; saveBinds(); if (binds.names === 'auto') inp.family = familyOf(inp.padName); else inp.family = binds.names; drawControls(); });
  const on = (id, f) => $(id).addEventListener('click', () => { tick(); f(); }); on('setupB', () => show('setup')); on('bindReset', () => { resetBinds(); drawControls(); say('Every control is back to how it started.'); }); on('askSkip', setupAction.skip); on('askAgain', setupAction.again); on('askKeep', setupAction.keep); on('askOk', () => show('help')); on('askOff', () => show('help')); if (binds.names !== 'auto') inp.family = binds.names;
}
