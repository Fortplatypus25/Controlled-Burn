// Names for places: what a dispatcher, a sign or the map would call the spot at x, z. And the moment the player walks into one of them.
import { hypot } from './num.js';
import { land } from './land.js'; import { nearRoad } from './roads.js'; import { kit } from './kit.js';
const ROAD = r => r.c === 'hwy' ? 'Route 9' : r.c === 'main' ? 'Main Street' : r.c === 'street' ? 'Court Street' : r.c === 'back' ? 'the back streets' : ({ 10: 'Grady Road', 11: 'Grady Road', 12: 'Grady Road', 14: 'Covered Bridge Road', 15: 'Covered Bridge Road', 16: 'Covered Bridge Road', 17: 'Vance Road', 18: 'Kessler Road', 19: 'Pruitt Road', 20: 'Orchard Road' })[r.i] || 'a farm lane';
/** shops and houses of the town by the name people use */
export const SHOP = { hardware: 'the hardware store', video: 'the video store', barber: 'the barber shop', pharmacy: 'the pharmacy', tavern: 'the tavern', thrift: 'the thrift store', paper: 'the Sorchville Ledger', antiques: 'the antique shop', bank: 'the bank', realty: 'the realty office', theatre: 'the picture house', arcade: 'the arcade', tvrepair: 'the TV repair shop', bakery: 'the bakery', diner: 'the diner', grocery: 'the grocery', postoffice: 'the post office', laundromat: 'the laundromat', firehouse: 'the fire house', courthouse: 'the courthouse', sheriff: "the sheriff's office", motel: 'the motel', gasstore: 'the gas station', canopy: 'the gas station', garage: 'the repair garage', coop: 'the farmers co-op', elevator: 'the grain elevator', church: 'the church', school: 'the school', watertower: 'the water tower', snackbar: 'the drive-in', truckstop: 'the truck stop', sawmill: 'the sawmill', lookout: 'the fire lookout', mast: 'the radio mast' };
const the = n => /^(Miller|Tanner|Whitaker|Lindqvist|Old Sawyer|Grady|Pruitt|Vance|Cole|Hatcher|Sutter|Kessler|Boone|Starlite|Fire|Radio|Route)/.test(n) ? 'the ' + n : n;
/** the place he is in: [name, x, z, radius] or null */
export function zone(x, z, more = 0) { let b = null, bd = 1e9; for (const p of land.C.places) { const d = hypot(x - p[1], z - p[2]); if (d < p[3] + more && d < bd) { bd = d; b = p; } } return b; }
export const inTown = (x, z) => Math.abs(x) < 290 && Math.abs(z) < 150;
/** "the Miller Farm", "the pharmacy on Main Street", "Kessler Road" */
export function where(x, z) {
  const Z = zone(x, z, 26); if (Z) return Z[0] === 'Home' ? 'the old barn house' : the(Z[0]); const T = inTown(x, z); if (T) { let b = null, bd = 17; for (const h of kit.builds) { const n = SHOP[h.b.k]; if (!n) continue; const d = hypot(h.x - x, h.z - z) - (h.r || 6) * .5; if (d < bd) { bd = d; b = n; } } if (b) return Math.abs(z) < 30 ? b + ' on Main Street' : b; return Math.abs(z) < 14 ? 'Main Street' : Math.abs(x) < 16 ? 'Court Street' : hypot(x - 65, z + 44) < 40 ? 'Courthouse Square' : 'the back streets'; }
  const q = nearRoad(x, z, 160, r => /hwy|county/.test(r.c)), F = zone(x, z, 260); if (q && F) return ROAD(q.r) + ' near ' + (F[0] === 'Home' ? 'the old barn house' : the(F[0])); if (q) return ROAD(q.r); return F ? 'the fields by ' + the(F[0]) : 'the woods';
}
/** for the corner of the map: short, without "the" */
export function title(x, z) { const Z = zone(x, z, 14); if (Z) return Z[0]; if (inTown(x, z)) return 'Sorchville'; const q = nearRoad(x, z, 30, r => /hwy|county/.test(r.c)); if (q) return ROAD(q.r); return 'Tallow County'; }
