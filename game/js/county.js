// The county as the game sees it: loads everything in the right order, keeps all of it moving once per frame, and knows where each mode begins.
import { hypot } from './num.js';
import * as THREE from 'three';
import { V3, clamp, quality, camera, eye } from './core.js';
import { loadLand, heightAt, groundAt, solids, spot } from './land.js'; import { loadKit } from './kit.js'; import { loadCars } from './cars.js';
import { buildKit, tickPlace, beforeDraw, world } from './place.js'; import { buildTerrain, setupPages, updateTerrain, vtInfo } from './terrain.js';
import { buildPlants, tickPlants, plantQuality, wade, pu, wind, lean } from './plants.js'; import { buildLeaves, tickLeaves } from './leaves.js'; import { tickBirds } from './birds.js';
import { day, tickDay, setHour } from './day.js'; import { wireSize } from './wires.js';
const tl = new THREE.TextureLoader();
/** a picture from the assets folder; srgb for colours */
export const load = (f, srgb, rep = true) => tl.loadAsync('./assets/' + f).then(t => { if (srgb) t.colorSpace = THREE.SRGBColorSpace; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; }, () => { throw Error('Could not load ' + f); });
/** x, z, direction (radians, 0 = +z), hour of the day */
export const PLACES = { title: [-80, -272, Math.PI + .25, 17.45], square: [66, -30, Math.PI, 16.6], home: [-170, 944, 1.3, 8.4] };
export const LOAD_STEPS = 7;
/** step(text) is called before each part, so that the bar can move */
export async function loadCounty(step) {
  await step('Surveying the county'); await loadLand(); await step('Unpacking the hardware store'); await Promise.all([loadKit(), loadCars()]); await step('Raising barns and stringing wire'); await buildKit(); await step('Laying out the ground'); await buildTerrain(); await step('Sowing wheat and corn'); await buildPlants(); await step('Shaking down the leaves');
  await buildLeaves(() => new THREE.TextureLoader().loadAsync('./assets/county/life.webp').then(t => { t.anisotropy = 4; return t; })); await step('Waiting for the light'); setHour(day.h); wireSize(innerWidth, innerHeight); addEventListener('resize', () => wireSize(innerWidth, innerHeight));
}
let level = ''; const sun = new V3();
/** everything that is not a person, a vehicle or a fire. who = everyone who can open doors and frighten birds: [{p, v, r}] */
export function tickCounty(dt, p, v, who, live) {
  if (level !== quality.level) { if (level) { setupPages(); plantQuality(); } level = quality.level; } lean.d = clamp((quality.scale - .3) / .5, .45, 1);
  if (dt > 0) tickDay(dt); for (const w of who) if (w.v && (w.p.x - p.x) ** 2 + (w.p.z - p.z) ** 2 < 480) wade(w.p, w.v, w.wade || .8, w.h || 1); if (live) { wade(p, v, 1.15, .98); pu.uFeet.value.copy(p); } else pu.uFeet.value.set(0, -99, 0);
  tickPlants(dt, p); tickPlace(dt, p, camera, live ? [p, ...who.filter(w => !w.wheels).map(w => w.p)] : [p]); tickLeaves(dt, p, v); tickBirds(dt, p, live ? hypot(v.x, v.y, v.z) : 0, who);
}
export const beforePicture = p => beforeDraw(camera, p);
/** after a jump to another place: paints the ground there and lets the eyes settle, so nothing blurry is seen */
export function arrive(n = 16) { camera.updateMatrixWorld(); for (let i = 0; i < n; i++) { updateTerrain(camera); if (!vtInfo.missing) break; } eye.snap = 1; }
/** a free place to stand within r metres of x, z, clear of walls and cars */
export function clearSpot(x, z, r0, r1, wide = .6, tries = 30) {
  for (let i = 0; i < tries; i++) { const a = Math.random() * 6.283, r = r0 + (r1 - r0) * Math.random(), X = x + Math.sin(a) * r, Z = z + Math.cos(a) * r, h = heightAt(X, Z); if (solids.near(X - wide, Z - wide, X + wide, Z + wide, near).some(b => b.y1 > h + .5 && b.y0 < h + 2)) continue; return [X, Z, groundAt(X, Z, h + .4)]; } return null;
} const near = [];
export { heightAt, spot, world, wind, day, setHour };
