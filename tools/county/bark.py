"""Two bark tiles one above the other (broadleaf, pine): bark_a.jpg colour, bark_b.jpg normal. usage: python3 -I tools/county/bark.py <folder> <output folder>"""
import sys, numpy as np
from PIL import Image
S, O = sys.argv[1:3]; a = Image.new('RGB', (512, 1024)); b = Image.new('RGB', (512, 1024))
for i, n in enumerate(('bark_brown_02', 'pine_bark')):
    c = np.asarray(Image.open(f'{S}/{n}_diff.jpg').convert('RGB').resize((512, 512), Image.LANCZOS), np.float32); l = c.mean(-1, keepdims=True); c = l + (c - l) * (.45 if i == 0 else .55); a.paste(Image.fromarray((c * (1.0 if i == 0 else .9)).clip(0, 255).astype(np.uint8)), (0, i * 512)); b.paste(Image.open(f'{S}/{n}_nor_gl.jpg').convert('RGB').resize((512, 512), Image.LANCZOS), (0, i * 512))
a.save(O + '/bark_a.jpg', quality=82); b.save(O + '/bark_b.jpg', quality=84, subsampling=0)
