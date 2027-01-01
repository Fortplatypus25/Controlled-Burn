"""The burnt edge round the big map: charred paper, a glowing line where it still eats its way in, brown scorch further inside.
   python3 tools/mapframe.py            writes game/assets/ui/burnt.webp"""
import os, numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, zoom
W, H = 1600, 900; rng = np.random.default_rng(5); OUT = os.path.join(os.path.dirname(__file__), '..', 'game', 'assets', 'ui', 'burnt.webp')
def fbm(cells, oct=6, g=.55):
    s = np.zeros((H, W)); a = 1; t = 0
    for o in range(oct):
        n = cells * 2 ** o; q = rng.random((n * 9 // 16 + 3, n + 3)); z = zoom(q, (H / (q.shape[0] - 2), W / (q.shape[1] - 2)), order=3)[:H, :W]; s += a * z; t += a; a *= g
    s /= t; return (s - s.min()) / (s.max() - s.min())
y, x = np.mgrid[0:H, 0:W]; e = np.minimum(np.minimum(x, W - 1 - x), np.minimum(y, H - 1 - y)).astype(float); cx = np.minimum(x, W - 1 - x); cy = np.minimum(y, H - 1 - y); corner = np.clip(1 - np.hypot(cx, cy) / 330, 0, 1)
n1, n2, n3 = fbm(5), fbm(14), fbm(50, 4, .7); d = e - 26 - (n1 - .5) * 105 - (n2 - .5) * 46 - (n3 - .5) * 9 - corner * 105
for px, py, r in [(210, 130, 34), (1395, 770, 42), (1440, 215, 22), (150, 690, 26)]: d = np.minimum(d, np.hypot(x - px, y - py) - r - (n2 - .5) * 34 - (n3 - .5) * 8)   # holes burnt through by sparks
char = np.clip(1 - d / 15, 0, 1); hole = np.clip(.5 - d / 3, 0, 1); scorch = np.exp(-np.clip(d, 0, None) / 46) * .82; rgb = np.zeros((H, W, 3)); grain = (n3 - .5)[..., None]
rgb[:] = np.array([66, 34, 14]) * (1 + grain * .5); rgb = rgb * (1 - char[..., None]) + (np.array([17, 11, 8]) * (1 + grain * 1.3)) * char[..., None]
glow = np.exp(-((d - 1.5) / 2.3) ** 2) * np.clip((n2 - .34) * 4.2, 0, 1); halo = gaussian_filter(glow, 7) * 1.5; rgb = rgb + glow[..., None] * np.array([255, 120, 28]) * 1.1 + halo[..., None] * np.array([190, 54, 6])
a = np.clip(np.maximum(np.maximum(hole, char * .97), scorch * (.75 + .5 * n2)) + glow + halo * .6, 0, 1); im = np.dstack([np.clip(rgb, 0, 255), a * 255]).astype(np.uint8); os.makedirs(os.path.dirname(OUT), exist_ok=True); Image.fromarray(im, 'RGBA').save(OUT, quality=72, method=6, alpha_quality=70); print(os.path.getsize(OUT))
