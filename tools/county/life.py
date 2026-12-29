"""Small things that the wind carries: single autumn leaves, a newspaper, a flyer, seed fluff, butterfly and moth wings. Writes life.webp (8 x 2 cells of 128 px).
usage: python3 -I tools/county/life.py <output folder>"""
import sys, os, math, numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage as ndi
OUT = sys.argv[1]; S = 512; rng = np.random.default_rng(11); R = rng.uniform
def noise(n, s=3, k=4): a = np.zeros((n, n)); [a.__iadd__(ndi.gaussian_filter(rng.standard_normal((n, n)), n / (s * 2 ** i), mode='wrap') * n / (s * 2 ** i) * .6 ** i) for i in range(k)]; a -= a.min(); return a / a.max()
yy, xx = np.mgrid[0:S, 0:S]; U = (xx - S / 2) / (S * .47); V = (S * .97 - yy) / (S * .94)  # u -1..1, v 0 at the stem .. 1 at the tip
def outline(f):
    P = np.array(f); im = Image.new('L', (S, S), 0); ImageDraw.Draw(im).polygon([(S / 2 + x * S * .47, S * .97 - y * S * .94) for x, y in P], fill=255); return np.asarray(im.filter(ImageFilter.GaussianBlur(5)).point(lambda v: max(0, min(255, (v - 96) * 4))).filter(ImageFilter.GaussianBlur(1)), np.float32) / 255
def maple():
    H = [(0, .19), (.05, .165), (.17, .11), (.24, .06), (.29, .12), (.45, .095), (.43, .17), (.55, .21), (.43, .275), (.36, .335), (.50, .345), (.56, .315), (.63, .385), (.76, .375), (.78, .45), (.96, .50), (.83, .57), (.86, .655), (.72, .645), (.66, .70), (.52, .625), (.38, .575), (.265, .545), (.275, .63), (.37, .705), (.29, .745), (.31, .84), (.20, .835), (.13, .90), (.06, .93), (0, 1.0)]
    J = lambda a, k: (a[0] * (1 + R(-.05, .05)), a[1] + R(-.012, .012)) if 0 < k < len(H) - 1 else a
    P = [J(a, k) for k, a in enumerate(H)]; L = [J(a, k) for k, a in enumerate(H)]; c = (0, .20)
    return P + [(-x * .97, y) for x, y in L[::-1][1:-1]], [(c, (s * x, y)) for x, y in ((.88, .505), (.47, .125)) for s in (-1, 1)] + [((0, .55), (s * .32, .705)) for s in (-1, 1)] + [((s * .45, .355), (s * .72, .40)) for s in (-1, 1)] + [((s * .45, .355), (s * .70, .66)) for s in (-1, 1)]
def strip(w):  # an outline from its half width along the middle vein
    t = np.linspace(.09, 1, 160); h = np.array([w(a) for a in t]); return [(a, b) for a, b in zip(h, t)] + [(-a * .96, b) for a, b in zip(h[::-1], t[::-1])]
oak = lambda: (strip(lambda t: max(.012, .42 * math.sin(math.pi * min(1, (t - .05) * 1.02)) ** .62 * (.60 + .34 * t + .27 * math.sin(2 * math.pi * 4.6 * t - 1.2)))), [((0, t), (s * .34 * math.sin(math.pi * t), t + .16)) for t in (.22, .42, .62, .8) for s in (-1, 1)])
poplar = lambda: (strip(lambda t: max(.01, .62 * math.sin(math.pi * min(1, ((t - .08) / .92)) ** .62) ** .8 * (1 + .03 * math.sin(t * 90)))), [((0, t), (s * .5 * (1 - t), t + .24)) for t in (.14, .27, .42, .58) for s in (-1, 1)])
elm = lambda: (strip(lambda t: max(.008, .40 * math.sin(math.pi * ((t - .08) / .92) ** .85) * (1 + .05 * math.sin(t * 120)))), [((0, t), (s * .36 * (1 - t * .8), t + .17)) for t in np.linspace(.14, .8, 7) for s in (-1, 1)])
def leaf(shape, cols, spots=.25, dry=.2):
    P, veins = shape; a = outline(P); d = ndi.distance_transform_edt(a > .5) / S; n = noise(S, 5); m = noise(S, 22, 3); c = [np.array(q) / 255 for q in cols]; k = np.clip(n * 1.5 - .25, 0, 1)[..., None]; col = c[0] * (1 - k) + c[1] * k
    vein = np.zeros((S, S), np.float32); im = Image.new('L', (S, S), 0); dr = ImageDraw.Draw(im); q = lambda p: (S / 2 + p[0] * S * .47, S * .97 - p[1] * S * .94); dr.line([q((0, 0)), q((0, .97))], fill=255, width=7)
    for p0, p1 in veins: dr.line([q(p0), q(p1)], fill=200, width=4); [dr.line([q((p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t)), q((p0[0] + (p1[0] - p0[0]) * (t + .2) + sd * .09 * (p1[1] - p0[1]), p0[1] + (p1[1] - p0[1]) * (t + .2) - sd * .09 * (p1[0] - p0[0])))], fill=110, width=2) for t in (.25, .5, .72) for sd in (-1, 1)]
    vein = np.asarray(im.filter(ImageFilter.GaussianBlur(1.3)), np.float32) / 255; col = col * (1 + .34 * vein[..., None]) + np.array([.10, .08, .02]) * vein[..., None]; edge = np.clip(1 - d / .045, 0, 1) * np.clip(m * 2 - .5, 0, 1); br = np.array([.23, .13, .07]); col = col * (1 - (edge * dry * 2.2).clip(0, .85)[..., None]) + br * (edge * dry * 2.2).clip(0, .85)[..., None]
    sp = np.clip((m - (1 - spots * .55)) * 14, 0, 1)[..., None] * .8; col = col * (1 - sp) + br * .8 * sp; col *= (.86 + .28 * noise(S, 40, 2))[..., None]
    st = Image.new('L', (S, S), 0); ImageDraw.Draw(st).line([q((0, .0)), q((0, .12))], fill=255, width=6); s = np.asarray(st, np.float32) / 255; col = np.where(((a < .5) & (s > .3))[..., None], np.array([.30, .20, .09]), col); return np.dstack([col.clip(0, 1), np.maximum(a, s)])
def paper(kind):
    im = Image.new('RGB', (S, S), (214, 206, 186) if kind == 0 else (222, 198, 112)); d = ImageDraw.Draw(im)
    if kind == 0:
        d.rectangle([40, 34, 472, 78], fill=(62, 58, 54)); d.rectangle([40, 92, 250, 260], fill=(120, 116, 108)); d.rectangle([54, 106, 236, 246], fill=(152, 148, 138))
        for c in range(3):
            for r in range(48): y = 92 + r * 8; x = 40 + c * 148; (y > 268 or c == 2 or c == 1 and x > 252) and d.line([x, y, x + 124 * R(.7, 1), y], fill=(118, 112, 102), width=3)
    else: d.rectangle([60, 60, 452, 150], fill=(150, 40, 30)); d.rectangle([100, 190, 412, 380], fill=(160, 120, 60)); [d.line([90, 410 + i * 22, 420, 410 + i * 22], fill=(110, 90, 50), width=5) for i in range(4)]
    v = np.asarray(im, np.float32) / 255 * (.82 + .3 * noise(S, 4))[..., None]; a = np.ones((S, S), np.float32); e = 14 + 12 * noise(S, 9); a[(xx < e) | (yy < e) | (S - xx < e) | (S - yy < e)] = 0; return np.dstack([v.clip(0, 1), ndi.gaussian_filter(a, 1.2)])
def fluff():
    im = Image.new('L', (S, S), 0); d = ImageDraw.Draw(im)
    for _ in range(150): a, l = R(-2.5, 2.5), R(.24, .47) * S; x, y = S / 2, S * .56; p = [(x, y)]; [p.append((x + math.sin(a + .25 * t * t) * l * t, y - math.cos(a + .25 * t * t) * l * t)) for t in (.33, .66, 1)]; d.line(p, fill=int(R(90, 230)), width=2)
    d.ellipse([S / 2 - 9, S * .56, S / 2 + 9, S * .66], fill=255); a = np.asarray(im.filter(ImageFilter.GaussianBlur(1.6)), np.float32) / 255; c = np.ones((S, S, 3)) * np.array([.95, .93, .88]); c[(np.hypot(xx - S / 2, (yy - S * .61) * .5) < 13)] = (.36, .22, .12); return np.dstack([c, a.clip(0, 1)])
def wings(base, dark, dots):  # open wings seen from above, body in the middle
    im = Image.new('RGB', (S, S), base); d = ImageDraw.Draw(im); m = Image.new('L', (S, S), 0); e = ImageDraw.Draw(m)
    for s in (-1, 1):
        q = lambda P: [(S / 2 + s * x * S, y * S) for x, y in P]; fw = q([(.012, .36), (.16, .16), (.36, .06), (.47, .08), (.45, .24), (.35, .42), (.20, .50), (.02, .50)]); hw = q([(.012, .46), (.22, .49), (.33, .58), (.32, .74), (.20, .84), (.09, .74), (.015, .60)])
        for P in (hw, fw): e.polygon(P, fill=255); d.line(P + [P[0]], fill=dark, width=30, joint='curve')
        for x, y in [(.36, .06), (.44, .14), (.35, .42), (.24, .48), (.33, .60), (.28, .74), (.16, .80)]: d.line(q([(.02, .47), (x, y)]), fill=dark, width=6)
        if dots: [d.ellipse([S / 2 + s * x * S - 5, y * S - 5, S / 2 + s * x * S + 5, y * S + 5], fill=(236, 226, 206)) for x, y in [(.44, .10), (.45, .17), (.43, .24), (.40, .31), (.38, .10), (.32, .64), (.31, .71), (.25, .79), (.19, .82)]]
    d.ellipse([S / 2 - 9, S * .30, S / 2 + 9, S * .66], fill=(30, 24, 20)); e.ellipse([S / 2 - 9, S * .30, S / 2 + 9, S * .66], fill=255); v = np.asarray(im.filter(ImageFilter.GaussianBlur(1.2)), np.float32) / 255 * (.88 + .24 * noise(S, 12))[..., None]; return np.dstack([v.clip(0, 1), np.asarray(m.filter(ImageFilter.GaussianBlur(1.5)), np.float32) / 255])
cells = [leaf(maple(), [(178, 42, 20), (206, 84, 26)]), leaf(maple(), [(214, 112, 26), (226, 156, 40)]), leaf(maple(), [(150, 62, 26), (116, 66, 34)], .6, .5), leaf(oak(), [(134, 78, 38), (108, 62, 34)], .4, .3), leaf(oak(), [(150, 66, 30), (168, 104, 48)], .3, .3),
  leaf(poplar(), [(226, 184, 44), (208, 158, 36)], .25, .2), leaf(poplar(), [(150, 118, 48), (120, 82, 40)], .6, .5), leaf(elm(), [(176, 150, 52), (132, 128, 56)], .35, .3), paper(0), paper(1), fluff(), wings((214, 104, 22), (26, 20, 18), 1), wings((168, 150, 126), (112, 94, 76), 0), leaf(elm(), [(116, 74, 40), (92, 58, 34)], .6, .6), leaf(maple(), [(206, 150, 44), (182, 88, 30)], .35, .3), wings((226, 206, 92), (190, 160, 70), 0)]
A = np.zeros((256, 1024, 4), np.float32)
for i, c in enumerate(cells):
    a = c[..., 3:]; w = np.concatenate([c[..., :3] * a, a], 2); f = S // 120; q = np.asarray([np.asarray(Image.fromarray(w[..., k].astype(np.float32)).resize((120, 120), Image.BOX)) for k in range(4)]).transpose(1, 2, 0); cc = np.zeros((128, 128, 4), np.float32); cc[4:124, 4:124] = q; al = cc[..., 3:]; rgb = np.where(al > .02, cc[..., :3] / np.maximum(al, .02), 0)
    m = al[..., 0] > .02; ix = ndi.distance_transform_edt(~m, return_indices=True)[1]; rgb = rgb[ix[0], ix[1]]; y, x = i // 8 * 128, i % 8 * 128; A[y:y + 128, x:x + 128] = np.dstack([rgb, al])
im = Image.fromarray((A.clip(0, 1) * 255).round().astype(np.uint8), 'RGBA'); im.save(os.path.join(OUT, 'life.webp'), quality=90, method=6, exact=True); print('life.webp', im.size, os.path.getsize(os.path.join(OUT, 'life.webp')))
