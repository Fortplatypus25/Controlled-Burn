"""Footprints (width along the front, depth) in metres of every building the kit can make. The front faces local +z.
county.py places them, kit.py models them. 'pad' is extra room kept free around a building."""
B = {
 # Main Street rows, built wall to wall
 'hardware': (14, 22), 'video': (10, 20), 'barber': (7, 18), 'pharmacy': (11, 20), 'tavern': (10, 20), 'thrift': (9, 20), 'paper': (9, 20), 'antiques': (10, 20),
 'bank': (14, 20), 'theatre': (16, 30), 'arcade': (11, 20), 'tvrepair': (8, 18), 'bakery': (8, 18), 'realty': (7, 16),
 # freestanding
 'diner': (20, 9), 'grocery': (36, 24), 'laundromat': (15, 13), 'postoffice': (16, 13), 'courthouse': (30, 20), 'sheriff': (18, 13), 'firehouse': (17, 16),
 'church': (11, 24), 'school': (62, 20), 'gasstore': (15, 9), 'canopy': (15, 9), 'motel': (52, 8), 'garage': (20, 13), 'coop': (24, 15), 'elevator': (11, 22),
 'truckstop': (24, 13), 'canopy2': (22, 12), 'screen': (30, 5), 'snackbar': (11, 8), 'watertower': (11, 11), 'lookout': (6, 6), 'mast': (5, 5), 'sawmill': (30, 14),
 # homes
 'ranch1': (17, 9), 'ranch2': (16, 9), 'bungalow1': (10, 13), 'bungalow2': (10, 12), 'cape': (11, 9), 'farmhouse1': (11, 13), 'farmhouse2': (12, 11), 'farmhouse3': (9, 14),
 'trailer1': (18, 4.6), 'trailer2': (17, 4.4), 'cabin': (8, 7), 'garage1': (7, 7), 'barnhouse': (11.6, 19), 'garagehome': (8, 10), 'shed': (3.6, 3), 'carport': (5, 6.5),
 # farms
 'barn1': (13, 22), 'barn2': (11, 18), 'barn3': (12, 20), 'polebarn': (18, 28), 'machshed': (16, 9), 'hayshed': (9, 15), 'coopchick': (5, 3.6), 'silo1': (6.4, 6.4), 'silo2': (6.8, 6.8),
 'grainbin': (7.2, 7.2), 'windpump': (3, 3), 'bridge_hwy': (11, 30), 'bridge_cov': (6.2, 26), 'bridge_plank': (5.4, 22),
}
