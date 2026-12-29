"""Ground materials for the virtual texture: 16 tiles in two tall pictures.
ground_a.webp: colour, with the height in the alpha channel.  ground_b.jpg: normal x, normal y, roughness.
Normal maps are levelled (none may lean to one side) and roughness is moved to the range that the material has outdoors: dry earth and
plants scatter light, only asphalt, wet pebbles and worn stone keep a shine under a low sun.
usage: python3 tools/county/ground.py <folder with the Poly Haven 1k jpgs (name_diff.jpg, name_nor_gl.jpg, name_rough.jpg, name_disp.jpg)>"""
import sys, os, numpy as np
from PIL import Image
SRC = sys.argv[1]; OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../game/assets/county'); Q = 512
#        name, colour gain, saturation, normal strength
L = [('leafy_grass', 1.0, .95, 1), ('forrest_ground_01', 1.0, .9, 1), ('sparse_grass', 1.12, .9, 1), ('withered_grass', .92, 1, 1), ('forest_leaves_04', .95, 1, 1), ('forest_leaves_03', .95, .95, 1), ('brown_mud_dry', .95, 1, 1), ('dirt', 1, 1, 1),
     ('gravel_floor_02', 1, 1, 1), ('ganges_river_pebbles', 1, 1, 1), ('rock_face', 1, 1, 1), ('rocky_terrain_02', 1, .9, 1), ('asphalt_02', 1, 1, 1), ('asphalt_04', 1, 1, 1), ('concrete_pavement', 1, 1, 1), ('stony_dirt_path', 1, 1, 1)]
ROUGH = [(.80, .5), (.90, .6), (.92, .6), (.86, .6), (.80, .7), (.82, .7), (.88, .8), (.94, .8), (.82, .9), (.72, .9), (.84, 1), (.92, .8), (.76, 1), (.86, 1), (.80, 1), (.90, .8)]  # mean, contrast
A = np.zeros((Q * 16, Q, 4), np.uint8); B = np.zeros((Q * 16, Q, 3), np.uint8); means = []
lin = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4); enc = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.clip(c, 0, 1) ** (1 / 2.4) - .055)
def half(a): return a.reshape(Q, 2, Q, 2, -1).mean((1, 3))
for i, (n, g, s, k) in enumerate(L):
    im = lambda m, mode: np.asarray(Image.open(f'{SRC}/{n}_{m}.jpg').convert(mode).resize((1024, 1024), Image.LANCZOS), np.float32) / 255
    c = half(lin(im('diff', 'RGB'))) * g; y = c @ np.array([.2126, .7152, .0722]); c = y[..., None] + (c - y[..., None]) * s; h = half(im('disp', 'L')[..., None])[..., 0]; lo, hi = np.percentile(h, [.5, 99.5]); h = np.clip((h - lo) / max(hi - lo, 1e-3), 0, 1)
    nr = half(im('nor_gl', 'RGB') * 2 - 1); nr[..., :2] *= k; r = half(im('rough', 'L')[..., None])[..., 0]; nr[..., :2] -= nr[..., :2].mean((0, 1)); r = np.clip(ROUGH[i][0] + (r - r.mean()) * ROUGH[i][1], .35, 1)
    A[i * Q:(i + 1) * Q, :, :3] = np.round(enc(c).clip(0, 1) * 255); A[i * Q:(i + 1) * Q, :, 3] = np.round(h * 254 + 1); B[i * Q:(i + 1) * Q] = np.round(np.stack([nr[..., 0] * .5 + .5, nr[..., 1] * .5 + .5, r], -1).clip(0, 1) * 255); means.append([round(float(v), 4) for v in c.mean((0, 1))]); print(i, n, means[-1], 'rough', round(float(r.mean()), 2))
Image.fromarray(A).save(f'{OUT}/ground_a.webp', quality=82, method=5, exact=True, alpha_quality=80); Image.fromarray(B).save(f'{OUT}/ground_b.jpg', quality=86, subsampling=0)
print(os.path.getsize(f'{OUT}/ground_a.webp'), os.path.getsize(f'{OUT}/ground_b.jpg'))
