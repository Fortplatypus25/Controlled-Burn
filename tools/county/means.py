"""Average colour of every material and scan picture, for the light that bounces off them (game/js/means.js).
usage: python3 -I tools/county/means.py"""
import re, json, numpy as np
from pathlib import Path
from PIL import Image
R = Path(__file__).resolve().parents[2]; A = R / 'game/assets/county'
def lin(c): c = c / 255.; return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
out = []
nk = len(re.findall(r'\["\w+",', (R / 'game/js/kitmats.js').read_text())); ns = int(re.search(r'SCAN_LAYERS = (\d+)', (R / 'game/js/scans.js').read_text()).group(1))
for f, n in (('kit_a.webp', nk), ('scan_a.webp', ns)):
    im = Image.open(A / f).convert('RGBA'); q = im.width // 4; a = np.asarray(im)
    for i in range(n):
        t = lin(a[i // 4 * q:(i // 4 + 1) * q, i % 4 * q:(i % 4 + 1) * q, :3].astype(np.float32)[::4, ::4]); out.append([round(float(v), 3) for v in t.reshape(-1, 3).mean(0)])
(R / 'game/js/means.js').write_text('// Written by tools/county/means.py: average colour (linear) of every picture layer, first the materials of kitmats.js, then the scans\nexport const MEANS = ' + json.dumps(out, separators=(',', ':')) + ';\n')
print(nk, ns, len(out), out[:3])
