// Skill tree data, progression and saving
export const BRANCHES = [{ id: 'move', name: 'Updraft', sub: 'Movement' }, { id: 'melee', name: 'Brawler', sub: 'Combos' }, { id: 'fire', name: 'Pyromancy', sub: 'Powers' }];
// row = depth; req = any one parent
export const SKILLS = [
  { id: 'wallrun', b: 'move', r: 0, c: 1, name: 'Heat Stride', d: 'Hold {sprint} against a wall to run along it or straight up it. Vault off the top.' },
  { id: 'dash2', b: 'move', r: 1, c: 0, req: ['wallrun'], name: 'Twin Dash', d: 'Fire Dash twice in the air before landing. Every dash leaves a flame trail that ignites enemies.' },
  { id: 'rocket', b: 'move', r: 1, c: 2, req: ['wallrun'], name: 'Rocket Jump', d: 'Hold {sprint}, then {jump}, to blast up to rooftop height.' },
  { id: 'after', b: 'move', r: 2, c: 0, req: ['dash2'], name: 'Afterburner', d: 'Hold {sprint} while flying for much faster jet flight.' },
  { id: 'launch', b: 'move', r: 2, c: 2, req: ['rocket'], name: 'Point Launch', d: 'Press {jump} just as a Cinder Step lands to blast onward.' },
  { id: 'thrift', b: 'move', r: 3, c: 0, req: ['after'], name: 'Thermal Lift', d: 'Flight uses half the heat, and heat recovers in mid-air.' },
  { id: 'comet', b: 'move', r: 3, c: 2, req: ['launch'], name: 'Comet Landing', d: 'Landing from a great height sends out a burning shockwave.' },
  { id: 'slip', b: 'move', r: 1, c: 1, req: ['wallrun'], name: 'Slipstream', d: 'Flame Slide goes faster and further. {jump} out of it for a long leap.' },
  { id: 'twister', b: 'move', r: 1, c: 3, req: ['wallrun'], name: 'Fire Twister', d: 'Fire Geyser leaves a whirling column of flame that hunts down enemies.' },
  { id: 'flash', b: 'move', r: 2, c: 3, req: ['rocket'], name: 'Flashfire', d: 'Cinder Step explodes where you re-form.' },
  { id: 'phoenix', b: 'move', r: 3, c: 1, req: ['launch'], name: 'Phoenix Dive', d: 'Your burning wings ignite and hurl away every enemy they touch.' },
  { id: 'wheel', b: 'melee', r: 0, c: 1, name: 'Flame Wheel', combo: 'L L H', d: 'Spin with both arms ablaze and hit everyone around you.' },
  { id: 'axe', b: 'melee', r: 1, c: 0, req: ['wheel'], name: 'Falling Axe', combo: 'Air L L L L', d: 'End an air chain with a heel drop that bounces the target.' },
  { id: 'flurry', b: 'melee', r: 1, c: 1, req: ['wheel'], name: 'Inferno Barrage', combo: 'L L L H', d: 'Eight rapid punches, then a double-palm blast.' },
  { id: 'counter', b: 'melee', r: 1, c: 2, req: ['wheel'], name: 'Flash Counter', combo: 'Dodge L', d: 'Strike out of a dodge for double damage and instant ignition.' },
  { id: 'spike', b: 'melee', r: 2, c: 0, req: ['axe'], name: 'Meteor Spike', combo: 'Air L L H', d: 'Smash an airborne enemy into the ground. The impact explodes.' },
  { id: 'back', b: 'melee', r: 2, c: 1, req: ['flurry'], name: 'Backdraft', combo: 'H H', d: 'Slam the ground and send a wall of fire racing forward.' },
  { id: 'kick', b: 'melee', r: 2, c: 2, req: ['counter'], name: 'Comet Kick', combo: 'Lash L', d: 'Fly down the lash feet first and kick your target across the square.' },
  { id: 'sling', b: 'melee', r: 3, c: 1, req: ['back', 'spike', 'kick'], name: 'Slingshot', combo: 'Lash H', d: 'Swing a lashed enemy overhead and hurl them into the others.' },
  { id: 'charge', b: 'fire', r: 0, c: 1, name: 'Charged Blast', d: 'Hold {shoot} for half a second to throw a fireball that explodes.' },
  { id: 'homing', b: 'fire', r: 1, c: 0, req: ['charge'], name: 'Heat Seeker', d: 'Fireballs curve towards the nearest enemy.' },
  { id: 'spread', b: 'fire', r: 1, c: 1, req: ['charge'], name: 'Wildfire', d: 'Burning enemies set fire to anyone who gets close.' },
  { id: 'cluster', b: 'fire', r: 1, c: 2, req: ['charge'], name: 'Cluster Cinder', d: 'Cinder bombs split into four more on impact.' },
  { id: 'breath', b: 'fire', r: 2, c: 0, req: ['homing'], name: "Dragon's Breath", d: 'The flamethrower reaches 50% further and burns hotter.' },
  { id: 'white', b: 'fire', r: 2, c: 1, req: ['spread'], name: 'White Heat', d: 'Deal 40% more damage to burning enemies. Your flames burn blue at the core.' },
  { id: 'chain', b: 'fire', r: 2, c: 2, req: ['cluster'], name: 'Combustion', d: 'Enemies who die while burning explode.' },
  { id: 'nova', b: 'fire', r: 3, c: 1, req: ['white', 'breath', 'chain'], name: 'Hypernova', d: 'Supernova charges twice as fast and hits half as wide again.' },
];
export const prog = { sp: 3, xp: 0, lvl: 1, own: {}, best: 0, bestWave: 0 };
export const has = id => !!prog.own[id];
export const need = () => 90 + prog.lvl * 45;
export const canBuy = s => !prog.own[s.id] && prog.sp > 0 && (!s.req || s.req.some(has));
const KEY = 'ashwalker.v1'; export const save = () => { try { localStorage.setItem(KEY, JSON.stringify(prog)); } catch { } };
export function restore(o) { if (!o) try { o = JSON.parse(localStorage.getItem(KEY)); } catch { } if (!o || typeof o !== 'object') return; for (const k of ['sp', 'xp', 'lvl', 'best', 'bestWave']) if (Number.isFinite(o[k])) prog[k] = o[k]; if (o.own) for (const s of SKILLS) if (o.own[s.id]) prog.own[s.id] = 1; }
export function addXp(n) { prog.xp += n; let up = 0; while (prog.xp >= need()) { prog.xp -= need(); prog.lvl++; prog.sp += 1; up++; } if (up) save(); return up; }
export const buy = s => { if (!canBuy(s)) return false; prog.own[s.id] = 1; prog.sp--; save(); return true; };
export const unlockAll = () => { for (const s of SKILLS) prog.own[s.id] = 1; save(); };
export const reset = () => { Object.assign(prog, { sp: 3, xp: 0, lvl: 1, own: {} }); save(); };
