"""Paints branch, bush, fern and grass cards from scanned leaves: plants_a.webp (colour + cut-out) and plants_b.jpg (normal x, normal y, shade).
A tall strip of 16 cells of 512 px: maple oak poplar pine / spruce apple bush dead / fern weeds corn wheat / tuft goldenrod vine bark-less twig.
usage: python3 -I tools/county/cards.py <folder with the Poly Haven leaf pictures> <output folder>"""
import sys, os, math, numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage as ndi
SRC, OUT = sys.argv[1:3]; Q = 512; rng = np.random.default_rng(7); R = rng.uniform; cache = {}
def scan(n):
    if n not in cache:
        c = np.asarray(Image.open(f'{SRC}/{n}_diff.jpg').convert('RGB').resize((1024, 1024)), np.float32) / 255; a = np.asarray(Image.open(f'{SRC}/{n}_alpha.jpg').convert('L').resize((1024, 1024)), np.float32) / 255; m = np.asarray(Image.open(f'{SRC}/{n}_nor_gl.jpg').convert('RGB').resize((1024, 1024)), np.float32) / 255
        lab, k = ndi.label(ndi.binary_opening(a > 128.5 / 255, iterations=1), np.ones((3, 3))); cache[n] = c, a, m, lab, ndi.find_objects(lab)
    return cache[n]
def leaf(n, i, turn=0, box=None):
    """cut one leaf out, turned so that its stem is at the bottom"""
    c, a, m, lab, sl = scan(n); s = sl[i - 1] if box is None else (slice(box[1], box[3]), slice(box[0], box[2])); k = ndi.binary_dilation(lab[s] == i, iterations=2) if box is None else 1.; al = a[s] * k; im = np.dstack([c[s], al]); nm = np.dstack([m[s], al]); im = Image.fromarray((im * 255).astype(np.uint8), 'RGBA'); nm = Image.fromarray((nm * 255).astype(np.uint8), 'RGBA')
    if turn: im = im.rotate(turn, Image.BICUBIC, expand=True); nm = turned(nm, turn); b = im.getchannel('A').point(lambda v: 255 * (v > 60)).getbbox(); im = im.crop(b); nm = nm.crop(b)
    return im, nm
def turned(nm, deg, expand=True, center=None):
    nm = nm.rotate(deg, Image.BICUBIC, expand=expand, center=center); v = np.asarray(nm, np.float32) / 255; x, y = v[..., 0] * 2 - 1, v[..., 1] * 2 - 1; r = math.radians(deg); o = v.copy(); o[..., 0] = (x * math.cos(r) - y * math.sin(r)) * .5 + .5; o[..., 1] = (x * math.sin(r) + y * math.cos(r)) * .5 + .5; return Image.fromarray((o.clip(0, 1) * 255).astype(np.uint8), 'RGBA')
class Card:
    def __init__(s): s.c = Image.new('RGBA', (Q, Q), (0, 0, 0, 0)); s.n = Image.new('RGBA', (Q, Q), (128, 128, 255, 0)); s.d = np.zeros((Q, Q), np.float32)
    def put(s, sp, x, y, size, deg, col=None, amt=.8, shade=1., bend=.45, lean=None):
        """stem end at x,y; deg clockwise from straight up; size = length in px"""
        im, nm = sp; k = size / im.height; w, h = max(2, round(im.width * k * R(.82, 1.05))), max(3, round(size)); im = im.resize((w, h), Image.LANCZOS); nm = nm.resize((w, h), Image.LANCZOS); p = int(math.hypot(w, h)) + 4; A = Image.new('RGBA', (2 * p, 2 * p), (0, 0, 0, 0)); A.paste(im, (p - w // 2, p - h)); N = Image.new('RGBA', (2 * p, 2 * p), (128, 128, 255, 0)); N.paste(nm, (p - w // 2, p - h)); A = A.rotate(-deg, Image.BICUBIC); N = turned(N, -deg, False)
        v = np.asarray(A, np.float32) / 255
        if col is not None: l = v[..., :3] @ np.array([.3, .6, .1]); a = v[..., 3] > .4; l = l / max(l[a].mean() if a.any() else 1, .02); v = v.copy(); v[..., :3] = v[..., :3] * (1 - amt) + np.clip(l[..., None] ** 1.1 * np.array(col), 0, 1) * amt
        v = v.copy(); v[..., :3] = np.clip(v[..., :3] * shade, 0, 1); A = Image.fromarray((v * 255).astype(np.uint8), 'RGBA'); q = np.asarray(N, np.float32).copy(); t = lean or (R(-bend, bend), R(-bend, bend)); q[..., 0] = (q[..., 0] + t[0] * 127).clip(0, 255); q[..., 1] = (q[..., 1] + t[1] * 127).clip(0, 255); q[..., 2] = 255 * min(1, shade); N = Image.fromarray(q.astype(np.uint8), 'RGBA')
        o = (round(x) - p, round(y) - p); s.c.alpha_composite(s_pad(A, o), (0, 0)); m = s_pad(N, o); m.putalpha(s_pad(A, o).getchannel('A')); s.n.alpha_composite(m, (0, 0))
    def stick(s, P, w0, w1, col):
        im = Image.new('RGBA', (Q, Q), (0, 0, 0, 0)); d = ImageDraw.Draw(im); n = Image.new('RGBA', (Q, Q), (0, 0, 0, 0)); e = ImageDraw.Draw(n)
        for i in range(len(P) - 1):
            t = i / max(1, len(P) - 2); w = max(1, round(w0 + (w1 - w0) * t)); g = R(.85, 1.15); d.line([tuple(P[i]), tuple(P[i + 1])], fill=tuple(int(min(255, c * g)) for c in col) + (255,), width=w); e.line([tuple(P[i]), tuple(P[i + 1])], fill=(int(128 + R(-30, 30)), 128, 210, 255), width=w)
        s.c.alpha_composite(im); s.n.alpha_composite(n)
def s_pad(im, o): r = Image.new('RGBA', (Q, Q), (0, 0, 0, 0)); r.paste(im, o); return r
def curve(x, y, deg, l, bend, n=9): P = [(x, y)]; a = math.radians(deg); [P.append((P[-1][0] + math.sin(a) * l / n, P[-1][1] - math.cos(a) * l / n)) or (a := a + math.radians(bend) / n) for _ in range(n)]; return P
def at(P, t): t *= len(P) - 1; i = min(int(t), len(P) - 2); f = t - i; a, b = P[i], P[i + 1]; return a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, math.degrees(math.atan2(b[0] - a[0], a[1] - b[1]))
def spray(sprites, pal, size, twigs=9, per=7, bark=(92, 74, 58), spread=(32, 62), amt=.8, droop=0, fill=1.0):
    """a leafy branch end growing up from the bottom middle"""
    k = Card(); M = curve(Q / 2, Q - 2, R(-5, 5), Q * .82, R(-16, 16)); T = [(M, 0)]
    for i in range(twigs): t = .10 + .80 * i / (twigs - 1); x, y, a = at(M, t); T.append((curve(x, y, a + (1 if i % 2 else -1) * R(*spread), Q * (.47 - .27 * t) * R(.85, 1.1), (1 if i % 2 else -1) * (-26 + droop)), 1))
    for lay in (0, 1):
        if lay: [k.stick(P, 6 if g == 0 else 3, 1.6, bark) for P, g in T]
        L = [(P, j / per + R(-.05, .05), sd) for P, g in T for j in range(1, per + 1 + 3 * (g == 0)) for sd in (-1, 1) if R(0, 1) < fill]; rng.shuffle(L)
        for P, t, sd in L:
            x, y, a = at(P, min(.995, max(0, t))); e = size * R(.72, 1.18) * (1 - .15 * t); sh = R(.45, .72) if lay == 0 else R(.80, 1.12); col = np.array(pal[rng.integers(len(pal))]) / 255 * R(.88, 1.12)
            if e < x < Q - e and e * .9 < y: k.put(sprites[rng.integers(len(sprites))], x + R(-5, 5), y + R(-5, 5), e, a + sd * R(28, 78) + droop * R(0, 1), col, amt, sh)
    return k
S1 = [leaf('shrub_01', i) for i in (16, 24, 27, 28, 31, 1)]; S3 = [leaf('shrub_03', i) for i in (1, 3, 20, 22, 28, 29, 27)]; OAK = [leaf('flower_gazania', 17, 52), leaf('flower_gazania', 1, 48), leaf('flower_gazania', 23, 82), leaf('dandelion_01', 17, 0), leaf('dandelion_01', 11, 0)]; TS = [leaf('shrub_04', i) for i in (2, 3, 8, 9, 10)]; IS = [leaf('island_tree_01_leaves', i) for i in (1, 4, 5, 8, 6)]
C = {}
C[0] = spray(S1, [(214, 92, 22), (196, 58, 20), (226, 138, 30), (180, 44, 22), (222, 116, 24), (150, 96, 30)], 62, 9, 6)
C[1] = spray(OAK, [(134, 70, 34), (152, 88, 40), (112, 58, 32), (122, 84, 38), (146, 62, 28), (98, 84, 40)], 70, 8, 6, (84, 72, 62))
C[2] = spray(S3, [(224, 184, 42), (208, 168, 38), (232, 200, 62), (176, 164, 48), (214, 150, 34)], 46, 10, 7, (120, 112, 96), droop=14)
def conifer(kind):
    k = Card(); M = curve(Q / 2, Q - 2, 0, Q * .80, R(-8, 8)); pine = kind == 'pine'; sp = [leaf('pine_tree_01_twig', 2), leaf('pine_tree_01_twig', 5, 82)] if pine else [leaf('fir_tree_01_twig', i) for i in (96, 103, 3, 6)]; pal = [(74, 92, 46), (88, 102, 52), (62, 82, 44)] if pine else [(48, 72, 48), (58, 82, 54), (42, 62, 44)]
    for lay in (0, 1):
        n = 12 if pine else 11
        if lay: k.stick(M, 7, 2, (88, 68, 52))
        for i in range(n):
            t = .06 + .90 * i / (n - 1); x, y, a = at(M, t)
            for sd in (-1, 1):
                P = curve(x, y, a + sd * R(38, 60), Q * (.40 - .27 * t), -sd * 22);
                if lay: k.stick(P, 3, 1.4, (88, 70, 54))
                for u in ((.35, .7, 1.) if pine else (.3, .75)): px, py, pa = at(P, u); k.put(sp[rng.integers(len(sp))], px, py, (Q * .20 if pine else Q * .23) * R(.85, 1.15), pa + R(-24, 24), np.array(pal[rng.integers(3)]) / 255 * R(.9, 1.15), .62, R(.5, .7) if lay == 0 else R(.85, 1.15), .3)
        k.put(sp[0], *at(M, 1)[:2], Q * .19, 0, np.array(pal[1]) / 255, .6, 1.05)
    return k
C[3] = conifer('pine'); C[4] = conifer('spruce'); C[5] = spray(TS + IS, [(94, 112, 48), (112, 126, 56), (128, 128, 48), (84, 100, 44)], 52, 9, 7, amt=.7)
d = ImageDraw.Draw(C[5].c); n = ImageDraw.Draw(C[5].n)
for _ in range(9):
    x, y, r = R(110, 400), R(70, 380), R(13, 17); d.ellipse([x - r, y - r, x + r, y + r], fill=(150, 28, 24, 255)); d.ellipse([x - r * .75, y - r * .8, x + r * .55, y + r * .5], fill=(186, 44, 34, 255)); d.ellipse([x - r * .5, y - r * .6, x, y - r * .1], fill=(220, 110, 70, 255)); n.ellipse([x - r, y - r, x + r, y + r], fill=(128, 150, 240, 255))
C[6] = spray(S1 + TS, [(120, 96, 40), (142, 60, 34), (104, 108, 48), (96, 84, 40), (160, 110, 44)], 40, 11, 7)
k = Card(); RB = [leaf('wild_rooibos_bush', i) for i in (7, 9, 12)]
for i in range(8): k.put(RB[i % 3], Q / 2 + R(-14, 14), Q - 4 - R(0, 90), Q * R(.55, .92), R(-42, 42), (.36, .30, .25), .7, R(.75, 1.1))
C[7] = k; k = Card(); FN = [leaf('fern_02', 0, box=(int(f[0] * 1024), int(f[1] * 1024), int(f[2] * 1024), int(f[3] * 1024))) for f in [(.09, .10, .235, .95), (.32, .02, .46, .77), (.53, .02, .67, .50), (.51, .50, .66, .97), (.715, .12, .83, .90)]]
for i, a in enumerate([-74, 70, -52, 50, -30, 28, -10, 9]): k.put(FN[i % 5], Q / 2 + R(-9, 9), Q - 3, Q * R(.62, .92) * (1 if abs(a) < 40 else .62), a, [(.42, .36, .13), (.34, .38, .13), (.55, .34, .12)][i % 3], .7, .62 + .05 * i)
C[8] = k; k = Card(); NT = [leaf('nettle_plant', i, t) for i, t in ((3, 90), (12, 60), (13, 0), (25, 90))]; DL = [leaf('dandelion_01', 17), leaf('dandelion_01', 11), leaf('weed_plant_02', 4)]
for i in range(9): k.put(DL[i % 3], Q / 2 + R(-26, 26), Q - 3, Q * R(.28, .5), -80 + 20 * i + R(-6, 6), [(.36, .40, .16), (.46, .42, .18), (.44, .30, .14)][i % 3], .6, R(.7, 1.05))
for i in range(4):
    P = curve(Q / 2 + R(-30, 30), Q - 3, R(-16, 16), Q * R(.55, .85), R(-14, 14)); k.stick(P, 4, 2, (110, 112, 60))
    for u in np.linspace(.25, .97, 7):
        for sd in (-1, 1): x, y, a = at(P, u); k.put(NT[rng.integers(4)], x, y, Q * R(.09, .13) * (1.3 - .6 * u), a + sd * R(45, 80), (.36, .42, .17), .55, R(.75, 1.1))
C[9] = k
def fibre(w, h, c0, c1, sx, seed): g = ndi.gaussian_filter1d(np.random.default_rng(seed).normal(size=(h, w)), sx, axis=0); g = (g - g.min()) / np.ptp(g); return np.asarray(c0)[None, None] * (1 - g[..., None]) + np.asarray(c1)[None, None] * g[..., None]
def strip(k, x0, w, c0, c1, prof, ridge=.6, sx=40, seed=1, y0=0, y1=Q):
    h = y1 - y0; a = np.zeros((Q, Q, 4), np.float32); n = np.zeros((Q, Q, 4), np.float32); f = fibre(w, h, c0, c1, sx, seed); xx = (np.arange(w) + .5) / w * 2 - 1
    for j in range(h):
        e = max(prof(1 - j / h), .02); m = np.clip((e - np.abs(xx)) * w / 2 + .5, 0, 1); a[y0 + j, x0:x0 + w, :3] = f[j] * (1 - .30 * np.exp(-(xx / .10) ** 2) * ridge)[:, None] * (.86 + .14 * np.abs(xx) / e).clip(0, 1.05)[:, None]; a[y0 + j, x0:x0 + w, 3] = m; n[y0 + j, x0:x0 + w] = np.stack([.5 + .32 * xx / e * ridge, np.full(w, .5), np.full(w, 1.), m], -1)
    k.c.alpha_composite(Image.fromarray((a.clip(0, 1) * 255).astype(np.uint8), 'RGBA')); k.n.alpha_composite(Image.fromarray((n.clip(0, 1) * 255).astype(np.uint8), 'RGBA'))
k = Card() # corn: leaf | stalk | ear in its husk | tassel
strip(k, 6, 116, (.50, .40, .22), (.80, .69, .43), lambda t: .95 * math.sin(math.pi * min(1, .10 + .55 * t if t < .6 else .43 + .57 * (t - .6) / .4 * 1.0)) if t < .995 else .02, 1., 60, 3); strip(k, 134, 52, (.52, .43, .23), (.74, .64, .38), lambda t: .98, .2, 60, 4); strip(k, 200, 104, (.62, .52, .30), (.88, .79, .54), lambda t: .95 * math.sin(math.pi * (.10 + .84 * t)) ** .7 if t < .8 else .55 * (1 - t) / .2 + .06, .5, 90, 5)
for i in range(11): P = curve(410, Q - 4, -34 + 6.8 * i, Q * R(.62, .92), (-34 + 6.8 * i) * .8); k.stick(P, 5, 3, (182, 154, 92)); [k.stick(curve(*at(P, u)[:2], at(P, u)[2] + s * 40, 13, 0, 2), 4, 3, (200, 172, 108)) for u in np.linspace(.3, 1, 15) for s in (-1, 1)]
C[10] = k; k = Card() # wheat: a few stalks with bearded heads
for i in range(17):
    x = 30 + i * 28 + R(-9, 9); P = curve(x, Q - 2, R(-7, 7), Q * R(.62, .74), R(-14, 14)); g = R(.86, 1.1); k.stick(P, 4, 3, tuple(int(c * g) for c in (196, 162, 88))); hx, hy, ha = at(P, 1); H = curve(hx, hy, ha, Q * .135, R(-12, 12), 8)
    for u in np.linspace(0, 1, 9):
        a, b, c = at(H, u)
        for s in (-1, 1): k.stick(curve(a, b, c + s * 9, Q * R(.09, .13), s * 4, 2), 1, 1, (222, 192, 122)); k.stick(curve(a, b, c + s * 24, 13, 0, 2), 7, 5, tuple(int(q * g) for q in (208, 166, 84)))
    if i % 3 == 0: x2, y2, a2 = at(P, .45); k.stick(curve(x2, y2, a2 + (55 if i % 2 else -55), 90, 60 if i % 2 else -60), 4, 1, (186, 152, 84))
C[11] = k
def tuft(blades, pal, n, tall=(.55, .97), lean=26):
    k = Card()
    for i in range(n): a = R(-lean, lean); k.put(blades[rng.integers(len(blades))], Q / 2 + R(-105, 105) + a * 1.3, Q - 2, Q * R(*tall) * (1 - abs(a) / 90), a, np.array(pal[rng.integers(len(pal))]) / 255, .82, .55 + .5 * i / n)
    return k
BL = [leaf('grass_medium_02', i) for i in (1, 14, 15, 5)]; BM = [leaf('grass_bermuda_01', i) for i in (27, 38, 34, 24, 1)]; C[12] = tuft(BL + BM, [(186, 160, 92), (168, 146, 78), (150, 140, 66), (200, 172, 106), (128, 128, 58)], 46)
k = Card(); SP = [leaf('shrub_03', 15), leaf('shrub_03', 61, 90)]
for i in range(9):
    a = -26 + 6.5 * i + R(-3, 3); P = curve(Q / 2 + a, Q - 2, a * .7, Q * R(.6, .78), a * .5); k.stick(P, 4, 2, (112, 104, 56)); x, y, b = at(P, 1); [k.put(SP[j % 2], *at(P, 1 - .11 * j)[:2], Q * R(.13, .2), b + (j % 2 * 2 - 1) * R(10, 48) * (j > 0), (.86, .62, .10), .85, R(.8, 1.1)) for j in range(5)]; [k.put(TS[rng.integers(5)], *at(P, u)[:2], Q * .10, at(P, u)[2] + s * 60, (.36, .38, .16), .7, R(.7, 1)) for u in np.linspace(.12, .7, 6) for s in (-1, 1)]
C[13] = k; C[14] = spray(IS + S1, [(136, 30, 26), (166, 46, 28), (110, 40, 28), (120, 90, 36)], 56, 8, 6)
k = Card() # soybean plant gone dry, with pods
for i in range(6):
    P = curve(Q / 2 + R(-36, 36), Q - 2, R(-22, 22), Q * R(.62, .9), R(-20, 20)); k.stick(P, 6, 3, (124, 96, 62)); [k.put(BL[3], *at(P, u)[:2], Q * R(.07, .10), at(P, u)[2] + s * R(20, 70), (.52, .38, .20), .9, R(.7, 1.1)) for u in np.linspace(.15, .98, 14) for s in (-1, 1)]; [k.put(S1[rng.integers(6)], *at(P, u)[:2], Q * R(.12, .18), at(P, u)[2] + s * R(40, 90), (.62, .48, .20), .85, R(.7, 1.1)) for u in np.linspace(.3, .95, 4) for s in (-1, 1) if R(0, 1) < .8]
C[15] = k
A = np.zeros((16 * Q, Q, 4), np.uint8); B_ = np.zeros((16 * Q, Q, 3), np.uint8); W = Image.new('RGBA', (4 * Q, 4 * Q), (96, 128, 176, 255))
for i, k in C.items():
    c = np.asarray(k.c, np.float32) / 255; m = np.asarray(k.n, np.float32) / 255; a = c[..., 3]; ix = ndi.distance_transform_edt(a < .55, return_distances=False, return_indices=True); rgb = c[..., :3][ix[0], ix[1]]; nm = m[..., :3][ix[0], ix[1]]  # spread colour under the cut-out so edges stay clean
    e = np.minimum.reduce([np.arange(Q)[None, :].repeat(Q, 0), np.arange(Q)[::-1][None, :].repeat(Q, 0), np.arange(Q)[:, None].repeat(Q, 1)]); a = a * np.clip(e / 3, 0, 1); A[i * Q:i * Q + Q] = np.dstack([rgb, a]) * 255; B_[i * Q:i * Q + Q] = nm * 255; W.alpha_composite(Image.fromarray(A[i * Q:i * Q + Q]), (i % 4 * Q, i // 4 * Q))
os.makedirs(OUT, exist_ok=True); Image.fromarray(A).save(f'{OUT}/plants_a.webp', quality=84, method=5, exact=True, alpha_quality=85); Image.fromarray(B_).resize((Q // 2, 8 * Q), Image.LANCZOS).save(f'{OUT}/plants_b.jpg', quality=86, subsampling=0)
print(os.path.getsize(f'{OUT}/plants_a.webp'), os.path.getsize(f'{OUT}/plants_b.jpg')); W.convert('RGB').resize((1400, 1400), Image.LANCZOS).save(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'work/cards.png'))
