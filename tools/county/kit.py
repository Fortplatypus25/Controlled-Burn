"""Materials for everything that people built: tiles in two pictures with four columns (tile i stands in column i % 4, row i // 4).
kit_a.webp: colour, and in the alpha channel how well the paint still sticks (or the cut-out of wire mesh and lattice).
kit_b.jpg: normal x, normal y, roughness.  usage: python3 -I tools/county/kit.py <folder with Poly Haven 1k jpgs>"""
import sys, os, numpy as np
from PIL import Image
from scipy import ndimage as ndi
SRC = sys.argv[1]; OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../game/assets/county'); Q = 512
lin = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4); enc = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.clip(c, 0, 1) ** (1 / 2.4) - .055)
def noise(sx, sy, seed): a = ndi.gaussian_filter(np.random.default_rng(seed).standard_normal((Q, Q)), (sy, sx), mode='wrap'); return (a - a.mean()) / a.std()
def octaves(s, seed, n=4, r=.55): return sum(noise(s / 2 ** i, s / 2 ** i, seed + i) * r ** i for i in range(n)) / sum(r ** (2 * i) for i in range(n)) ** .5
def slopes(h, k): return -(np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k, (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k  # x, y with y pointing up the picture
yy, xx = np.mgrid[0:Q, 0:Q]; u = (xx + .5) / Q; v = (yy + .5) / Q
def scan(n, part=None, turn=False):
    """colour (linear), normal, roughness, height of a scanned material; part = (x0, y0, x1, y1) of the tile"""
    f = lambda m, mode: Image.open(f'{SRC}/{n}_{m}.jpg').convert(mode)
    def get(m, mode):
        if not os.path.exists(f'{SRC}/{n}_{m}.jpg'): return None
        im = f(m, mode); im = im if im.size[0] % Q == 0 and im.size[1] % Q == 0 else im.resize((1024, 1024), Image.LANCZOS); a = np.asarray(im, np.float32) / 255
        if turn: a = np.rot90(a)
        return np.asarray(a, np.float32)
    c, nr, r, h = get('diff', 'RGB'), get('nor_gl', 'RGB'), get('rough', 'L'), get('disp', 'L'); c = lin(c); nr = nr * 2 - 1
    if turn: nr = np.stack([-nr[..., 1], nr[..., 0], nr[..., 2]], -1)
    half = lambda a: a.reshape(Q, a.shape[0] // Q, Q, a.shape[1] // Q, -1).mean((1, 3)).squeeze()
    c, nr, r = half(c), half(nr), half(r); h = half(h) if h is not None else r * 0 + .5; lo, hi = np.percentile(h, [1, 99]); return c, nr[..., :2] - nr[..., :2].mean((0, 1)), r, ((h - lo) / max(hi - lo, 1e-3)).clip(0, 1)
def grey(c, mean=.62, keep=.12, contrast=1.):
    """neutral version of a surface, to be tinted in the game"""
    y = c @ np.array([.2126, .7152, .0722]); m = y.mean(); y = np.clip(m * (y / m) ** contrast, 0, None); g = y / y.mean() * mean; return np.clip(g[..., None] + (c / c.mean((0, 1)) - (c.mean(-1) / c.mean())[..., None]) * mean * keep, 0, 1)
peelmap = scan('wood_peeling_paint_weathered'); pm = peelmap[0].mean(-1); pm = ndi.gaussian_filter((pm - pm.mean()) / pm.std(), .8, mode='wrap'); PEEL = np.clip(.5 - pm * .16 + octaves(40, 5) * .16, 0, 1)
T = {}; NAMES = []
def even(c, k=.85):
    """takes out light and dark patches larger than a seventh of the picture: they would show as a pattern on long walls"""
    c = np.broadcast_to(np.asarray(c, float), (Q, Q, 3)); y = c @ np.array([.2126, .7152, .0722]) + 1e-4; b = ndi.gaussian_filter(y, Q / 14, mode='wrap'); f = (b.mean() / b) ** k; m = ndi.gaussian_filter(c, (Q / 14, Q / 14, 0), mode='wrap') + 1e-4; hue = (m / m.mean((0, 1))) / (b / b.mean())[..., None]; return np.clip(c * f[..., None] / hue ** k, 0, 1)
def put(name, size, c, n, r, a=None, metal=0, kind=0):
    if name not in ('logend', 'hayend', 'awning', 'carpet', 'wallpb', 'mesh', 'lattice', 'roses'): c = even(c)
    T[name] = (np.broadcast_to(np.asarray(c, float), (Q, Q, 3)), n, np.broadcast_to(np.asarray(r, float), (Q, Q)), np.ones((Q, Q)) if a is None else a); NAMES.append((name, size, metal, kind))
def S(n, size, name=None, gain=1., sat=1., nk=1., rough=None, metal=0, kind=0, tint=None, contrast=1., keep=.12, turn=False, a=None):
    c, nr, r, h = scan(n, turn=turn); y = c @ np.array([.2126, .7152, .0722]); c = (y[..., None] + (c - y[..., None]) * sat) * gain if tint is None else grey(c, tint, keep, contrast)
    if rough: r = np.clip(rough[0] + (r - r.mean()) * rough[1], .1, 1)
    put(name or n, size, c, nr * nk, r, a if a is not None else None, metal, kind); return h
# kind: 0 as it is, 1 painted wood (bare wood shows where the paint is gone), 2 painted metal (rust shows), 3 painted masonry, 4 cut-out, 5 cloth, 6 two colours by a mask, 7 bare metal, 8 varnished wood
# metal is 1 for bare metal and 0 for everything else (paint, rust, wood, stone are no metals); painted metal turns to bare or galvanised metal in the game by its colour
h = S('brown_planks_05', 1.15, 'clap', tint=.74, contrast=.7, keep=.1, rough=(.62, .7), kind=1); T['clap'] = (*T['clap'][:3], np.clip(PEEL * .75 + h * .30, 0, 1))
h = S('brown_planks_03', 2.1, 'batten', tint=.70, contrast=.75, keep=.1, rough=(.74, .6), kind=1); T['batten'] = (*T['batten'][:3], np.clip(np.roll(PEEL.T, 91, 0) * .8 + h * .22, 0, 1))
S('weathered_planks', 1.9, 'oldwood', gain=1.9, sat=.62, rough=(.86, .7)); S('brown_planks_07', .95, 'oldclap', gain=.85, sat=.7, rough=(.84, .7))
S('red_brick', 1.15, 'brick', gain=.80, sat=.74, rough=(.86, .7)); S('red_brick_03', .86, 'brick2', gain=1.05, sat=.78, rough=(.84, .7)); S('factory_brick', .96, 'brick3', gain=.95, sat=.85, rough=(.86, .7))
S('painted_brick', 1.15, 'brickp', tint=.70, contrast=.8, keep=.05, rough=(.70, .6), kind=3); S('concrete_block_wall', 1.2, 'block', tint=.66, contrast=.6, keep=.05, nk=.9, rough=(.80, .6), kind=3)
S('grey_roof_01', 2.9, 'shingle', tint=.62, contrast=.75, keep=.2, rough=(.90, .5)); S('corrugated_iron_02', 2.1, 'corr', tint=.62, contrast=.8, keep=.1, rough=(.52, .8), metal=0, kind=2); T['corr'] = (*T['corr'][:3], np.clip(.62 + octaves(46, 31) * .17 + noise(3, 60, 32) * .06, 0, 1))
S('rusty_metal_04', 1.6, 'rust', gain=1.15, rough=(.84, .7), metal=0); S('bitumen', 3.2, 'tar', gain=1.4, sat=.5, rough=(.88, .5)); S('painted_concrete_02', 2.6, 'concrete', tint=.44, contrast=1.1, keep=.15, rough=(.84, .5))
S('painted_plaster_wall', 2.4, 'stucco', tint=.72, contrast=.9, keep=.05, nk=1.3, rough=(.88, .5), kind=3); S('old_stone_wall', 1.9, 'stone', gain=.8, sat=.7, rough=(.88, .6)); S('rough_wood', 1.1, 'timber', gain=1.0, sat=.9, rough=(.84, .6)); S('weathered_brown_planks', 2.0, 'deck', gain=1.3, sat=.62, rough=(.82, .6))
S('raw_plank_wall', 1.0, 'lumber', gain=.85, rough=(.76, .6)); S('wood_cabinet_worn_long', 1.2, 'doorwood', gain=1.5, sat=.8, rough=(.46, .9), kind=8); S('bark_willow', 1.0, 'bark', gain=1.5, sat=.8, rough=(.92, .4)); S('wood_planks_grey', 1.25, 'panel', tint=.70, contrast=.55, keep=.08, rough=(.72, .5), kind=1); T['panel'] = (*T['panel'][:3], np.clip(PEEL[::-1] * .8 + .18, 0, 1))
# drawn from scratch
b = noise(2.2, 90, 41) * .5 + noise(1, 40, 42) * .3 + octaves(60, 43) * .4; nx, ny = slopes(b * .010, 14); put('paint', 1.0, .78 * (1 + b * .018)[..., None] * [1, 1, 1], np.dstack([nx, ny]), np.clip(.46 + b * .03, 0, 1), np.clip(np.roll(PEEL, 200, 1) * .9 + .12, 0, 1), 0, 1)
b = octaves(90, 51) * .5 + noise(30, 1, 52) * .15; nx, ny = slopes(octaves(70, 53) * .05, 6); put('sheet', 1.4, .74 * (1 + b * .02)[..., None] * [1, 1, 1], np.dstack([nx, ny]), np.clip(.40 + octaves(60, 54) * .06, .1, 1), np.clip(.70 + octaves(30, 55) * .15 + octaves(6, 56) * .07, 0, 1), 0, 2)
b = noise(60, .8, 61) * .6 + noise(30, .6, 62) * .4; nx, ny = slopes(b * .05, 1.5); put('alu', 1.0, .66 * (1 + b * .03)[..., None] * [1, 1, 1.01], np.dstack([nx, ny]), np.clip(.36 + b * .03 + octaves(40, 63) * .05, .12, 1), None, 1, 7)
b = octaves(20, 71) * .5 + noise(1, 1, 72) * .5; nx, ny = slopes(b * .03, 3); put('rubber', .6, .035 * (1 + b * .2)[..., None] * [1, 1, 1], np.dstack([nx, ny]), np.clip(.82 + b * .04, 0, 1))
stripe = ((u * 6) % 1 < .5).astype(float); weave = np.sin(u * 2 * np.pi * 128) * np.sin(v * 2 * np.pi * 128); nx, ny = slopes(weave * .04 + octaves(50, 81) * .12, 3); put('awning', 1.5, (.74 * (1 + weave * .03 + octaves(40, 82) * .03))[..., None] * [1, 1, 1], np.dstack([nx, ny]), .86 + 0 * u, stripe * .5 + .25, 0, 6); put('canvas', 1.5, (.74 * (1 + weave * .03 + octaves(40, 82) * .03))[..., None] * [1, 1, 1], np.dstack([nx, ny]), .88 + 0 * u, None, 0, 5)
def straw(n, L, w, seed, ang, spread):
    """layers of straws; the later ones lie on top"""
    r = np.random.default_rng(seed); h = np.zeros((Q, Q)); c = np.zeros((Q, Q, 3)) + [.16, .11, .045]
    for i in range(n):
        a = ang + r.normal(0, spread); x0, y0 = r.random(2) * Q; l = L * r.uniform(.5, 1.3); t = np.arange(0, l, .7); X = np.round(x0 + np.cos(a) * t + 4 * np.sin(t / l * 3 + i)).astype(int); Y = np.round(y0 + np.sin(a) * t).astype(int); lev = .3 + .7 * i / n; col = np.array([.62, .47, .235]) * r.uniform(.45, 1.12) * [1, r.uniform(.93, 1.05), r.uniform(.8, 1.15)]
        for k in range(w): c[(Y + k) % Q, X % Q] = col * (1 - .30 * k / w); h[(Y + k) % Q, X % Q] = lev + .16 * np.sin((k + .5) / w * np.pi)
    return c, h
c, h = straw(5200, 110, 3, 91, 0, .16); wrap = 1 - .35 * np.exp(-((v * 9 % 1 - .5) / .06) ** 2); nx, ny = slopes(ndi.gaussian_filter(h, .6, mode='wrap'), 1.1); put('hay', 1.3, c * wrap[..., None], np.dstack([nx, ny]), .95 + 0 * u)
rr = np.hypot(u - .5, v - .5) * 2; th = np.arctan2(v - .5, u - .5); tex = noise(2, 2, 95) * .35 + noise(1, 1, 96) * .25; sp = np.sin((rr * 17 - th / (2 * np.pi)) * 2 * np.pi); b = sp * .35 + tex; nx, ny = slopes(b * .5, .9); put('hayend', 1.0, np.array([.50, .375, .18]) * (1 + .30 * np.clip(b, -1.5, 1.5))[..., None], np.dstack([nx, ny]), .95 + 0 * u)
ring = np.sin(rr * 46 + 2.4 * noise(40, 40, 98) * .5 + .6 * np.sin(th * 3)); crack = (np.abs(np.sin(th * 3.5 + .5 * noise(12, 12, 99))) < .045 * (1 - rr)) * 1.; b = ring * .22 + tex * .5; nx, ny = slopes(b * .3 - crack, .8); rim = np.clip((rr - .90) * 20, 0, 1)[..., None]; hw = np.clip((rr + .05 * tex - .38) / .22, 0, 1)[..., None]; gy = np.clip(tex * .9 + .25, 0, .6)[..., None]; lc = np.array([.335, .215, .12]) * (1 - hw) + np.array([.48, .345, .20]) * hw; lc = lc * (1 - gy) + np.array([.33, .30, .26]) * gy; put('logend', 1.0, lc * (1 + .26 * ring * (.6 + .4 * np.sin(rr * 9 + 1)) + .16 * tex - .60 * crack)[..., None] * (1 - rim) + np.array([.10, .07, .045]) * rim, np.dstack([nx, ny]), .86 + 0 * u)
g = 9; d1 = np.abs(((u + v) * g) % 1 - .5) * 2; d2 = np.abs(((u - v) * g) % 1 - .5) * 2; m = np.minimum(d1, d2); a = np.clip((.17 - m) / .05 + .5, 0, 1); nx, ny = slopes(ndi.gaussian_filter(np.clip(.2 - m, 0, .2) * 5, .7, mode='wrap'), 1.2); put('mesh', .56, .52 + 0 * np.dstack([u] * 3), np.dstack([nx, ny]), .45 + 0 * u, a, 1, 4)
g = 5; d1 = np.abs(((u + v) * g) % 1 - .5) * 2; d2 = np.abs(((u - v) * g) % 1 - .5) * 2; m = np.minimum(d1, d2); a = np.clip((.42 - m) / .05 + .5, 0, 1); nx, ny = slopes(ndi.gaussian_filter((d1 < .42) * 1. + (d2 < .42) * .6, 1, mode='wrap'), .7); put('lattice', .62, .72 + 0 * np.dstack([u] * 3), np.dstack([nx, ny]), .6 + 0 * u, a, 0, 4)
# ---------- inside: floors, walls, furniture, metal, cloth ----------
S('wood_floor_worn', 1.9, 'floorw', gain=.86, sat=.88, contrast=1, rough=(.40, 1.1), kind=8); S('old_wood_floor', 2.0, 'floorold', gain=1.45, sat=.95, rough=(.66, .9), kind=8); S('wood_table_worn', 1.4, 'table', gain=1.5, sat=.9, rough=(.40, 1.1), kind=8); S('wood_table_001', 1.6, 'dkwood', gain=1.15, sat=.85, rough=(.34, 1.), kind=8)
h = S('white_planks_clean', 1.5, 'bead', tint=.76, contrast=.8, keep=.05, nk=1.5, rough=(.50, .8), kind=1); T['bead'] = (*T['bead'][:3], np.clip(np.roll(PEEL[::-1].T, 133, 1) * .85 + .16, 0, 1))
from PIL import ImageDraw
def paper(draw, seed, base, size):
    """wallpaper: drawn four times as large, repeated, aged"""
    k = 3; im = Image.new('RGB', (Q * k, Q * k), base); g = ImageDraw.Draw(im); draw(g, Q * k, np.random.default_rng(seed)); c = lin(np.asarray(im.resize((Q, Q), Image.LANCZOS), np.float32) / 255); print_ = c.mean(-1); age = octaves(110, seed + 1); spots = np.clip(octaves(34, seed + 2) - 1.25, 0, 1); seam = np.exp(-(((u * 2) % 1 - .5) / .0035) ** 2)
    c = c * (1 + .06 * age)[..., None] * [1, .985 - 0 * 1, .95]; c = c * (1 - spots[..., None] * [.22, .30, .42]) * (1 - .32 * seam[..., None]); nx, ny = slopes(octaves(3, seed + 3) * .05 + (print_ - print_.mean()) * .5 - seam * .4, 1.0); return c, np.dstack([nx, ny]), np.clip(.80 + .05 * noise(2, 2, seed + 4) * .3 - .06 * (print_ - print_.mean()), 0, 1)
def roses(g, W, r):
    for i in range(8): x = W * i / 8; g.rectangle([x + W * .040, 0, x + W * .0425, W], fill=(200, 184, 150)); g.rectangle([x + W * .083, 0, x + W * .0855, W], fill=(200, 184, 150))
    for i in range(4):
        for j in range(3):
            x0 = W * (i + .5) / 4; y0 = W * (j + (.5 if i % 2 else 0)) / 3
            for ox in (-W, 0, W):
                for oy in (-W, 0, W):
                    x, y = x0 + ox, y0 + oy
                    if not (-W * .1 < x < W * 1.1 and -W * .1 < y < W * 1.1): continue
                    for a, l, c in [(20, .050, (124, 130, 92)), (75, .043, (146, 150, 110)), (150, .052, (118, 126, 88)), (205, .045, (140, 146, 104)), (285, .050, (128, 134, 94)), (330, .040, (150, 154, 116))]:
                        t = np.radians(a + 8 * i); px, py = np.cos(t), np.sin(t); L = W * l; g.polygon([(x + px * L * q + py * L * e, y + py * L * q - px * L * e) for q, e in [(.3, 0), (.6, .17), (1.0, .10), (1.25, 0), (1.0, -.12), (.6, -.17)]], fill=c)
                    for (dx, dy, s) in [(0, 0, 1.), (.030, .024, .62), (-.031, .021, .58)]:
                        for q, c in [(1, (168, 92, 80)), (.80, (190, 118, 100)), (.58, (172, 96, 84)), (.40, (204, 142, 122)), (.20, (156, 80, 70))]: R = W * .0235 * s * q; cx, cy = x + W * dx + R * .18 * np.sin(q * 9), y + W * dy + R * .18 * np.cos(q * 7); g.ellipse([cx - R, cy - R * .92, cx + R, cy + R * .92], fill=c)
def sprigs(g, W, r):
    n = 14
    for i in range(n): x = W * i / n; g.rectangle([x, 0, x + W / n * .5, W], fill=(158, 166, 142)); g.rectangle([x, 0, x + W * .002, W], fill=(126, 132, 108)); g.rectangle([x + W / n * .5, 0, x + W / n * .5 + W * .002, W], fill=(126, 132, 108))
    for i in range(n):
        for j in range(12):
            x = W * (i + .75) / n; y = W * (j + (.5 if i % 2 else 0)) / 12
            for oy in (0, -W, W):
                for a in (-50, 0, 50): t = np.radians(a - 90); g.line([(x, y + oy + W * .010), (x + np.cos(t) * W * .012, y + oy + np.sin(t) * W * .012)], fill=(120, 118, 84), width=4); R = W * .0034; cx, cy = x + np.cos(t) * W * .012, y + oy + np.sin(t) * W * .012; g.ellipse([cx - R, cy - R, cx + R, cy + R], fill=(150, 92, 76))
c, nr, r = paper(roses, 301, (226, 212, 182), 1.06); put('wallpa', .82, c, nr, r); c, nr, r = paper(sprigs, 321, (222, 210, 182), 1.06); put('wallpb', 1.06, c, nr, r)
sc = np.clip(noise(1, 26, 341) * .5 + noise(22, 1, 342) * .5 - 1.5, 0, 1); wax = octaves(46, 343); S('linoleum_brown', 1.5, 'lino', tint=.66, contrast=1.1, keep=.1, rough=(.36, .8)); T['lino'] = (T['lino'][0] * (1 - .4 * sc[..., None]) * (1 + .05 * wax[..., None]), T['lino'][1], np.clip(T['lino'][2] + .10 * wax + .25 * sc, .14, 1), T['lino'][3])
iu, iv = (u * 4).astype(int), (v * 4).astype(int); chk = (iu + iv) % 2; fu, fv = u * 4 % 1, v * 4 % 1; st = np.where(chk, noise(26, 1.6, 351), noise(1.6, 26, 352)); ev = np.minimum(np.minimum(fu, 1 - fu), np.minimum(fv, 1 - fv)); seam = np.clip(1 - ev / .008, 0, 1); rv = np.random.default_rng(5).normal(0, 1, (4, 4))[iv, iu]
hh = octaves(60, 353) * .05 - seam * .5 + rv * .02; nx, ny = slopes(ndi.gaussian_filter(hh, .6, mode='wrap'), .8); tl = np.random.default_rng(6).normal(0, .012, (2, 4, 4)); put('vct', 1.22, (.80 * (1 + .05 * st + .03 * rv + .03 * wax) * (1 - .55 * seam) * (1 - .35 * sc))[..., None] * [1, .985, .95], np.dstack([nx + tl[0][iv, iu], ny + tl[1][iv, iu]]), np.clip(.27 + .07 * wax + .25 * sc + .3 * seam, .1, 1), chk * .8 + .1, 0, 6)
rw = (v * 8).astype(int); uo = u * 4 + (rw % 2) * .5; cu, cv = uo % 1, v * 8 % 1; e_ = np.minimum(np.minimum(cu, 1 - cu) * .152, np.minimum(cv, 1 - cv) * .076) / .0032; gl = np.clip(e_ - .45, 0, 1); hh = np.clip(e_ / 2.2, 0, 1) ** .5; nx, ny = slopes(ndi.gaussian_filter(hh, 1.0, mode='wrap'), 1.0); ci = uo.astype(int) % 4; rg = np.random.default_rng(9); tl = rg.normal(0, .016, (2, 8, 4)); tv = rg.normal(0, 1, (8, 4))[rw, ci]; cr = np.clip(1 - np.abs(octaves(9, 361)) / .05, 0, 1) * (tv > .5)
put('subway', .61, (np.clip(gl, 0, 1) * (.80 + .02 * tv) * (1 - .12 * cr) + (1 - gl) * .30)[..., None] * [1, .975, .92], np.dstack([nx + tl[0][rw, ci] * gl, ny + tl[1][rw, ci] * gl]), np.clip(.09 + .85 * (1 - gl) + .05 * np.abs(octaves(30, 362)), .05, 1))
pu, pv = u * 2 % 1 - .5, v * 2 % 1 - .5; rr2 = np.hypot(pu, pv); an = np.arctan2(pv, pu); sq = np.maximum(np.abs(pu), np.abs(pv)); hh = .9 * np.exp(-((sq - .44) / .022) ** 2) + .55 * np.exp(-((sq - .36) / .014) ** 2) + np.clip(1 - rr2 / .30, 0, 1) ** .7 * (.55 + .45 * np.cos(an * 8) * np.clip(rr2 / .16, 0, 1)) + .8 * np.exp(-(rr2 / .045) ** 2) + .6 * np.exp(-((rr2 - .30) / .016) ** 2)
for a_ in (-1, 1):
    for b_ in (-1, 1): d_ = np.hypot(pu - a_ * .30, pv - b_ * .30); hh += .75 * np.clip(1 - d_ / .055, 0, 1) ** .6
nx, ny = slopes(ndi.gaussian_filter(hh, .8, mode='wrap'), 2.6); low = ndi.gaussian_filter(hh, 5, mode='wrap') - hh; put('tin', .61, (.74 * (1 - .30 * np.clip(low * 1.6, 0, 1)) * (1 + .03 * wax))[..., None] * [1, 1, 1], np.dstack([nx, ny]), np.clip(.46 + .10 * wax, .2, 1), np.clip(.60 + octaves(26, 371) * .16 + .14 * np.clip(hh, 0, 1), 0, 1), 0, 2)
S('fabric_leather_02', 1.0, 'leath', tint=.62, contrast=1.25, keep=.35, rough=(.44, 1.2)); S('leather_white', .7, 'vinyl', tint=.72, contrast=1.2, keep=.1, nk=1.3, rough=(.32, 1.)); S('rough_linen', .5, 'cloth', tint=.74, contrast=1.2, keep=.05, rough=(.93, .3), kind=5); S('hessian_230', .34, 'burlap', gain=1.05, sat=.9, rough=(.94, .3), kind=5)
S('wool_boucle', .55, 'tweed', gain=1.0, sat=1.1, rough=(.95, .3), kind=5); T['tweed'] = (T['tweed'][0] * [1.0, .70, .42], *T['tweed'][1:]); S('gingham_check', .5, 'gingham', gain=1.0, rough=(.90, .3), kind=5); T['gingham'] = (T['gingham'][0][..., [1, 0, 0]] * [1, .92, .80], *T['gingham'][1:]); S('dirty_carpet', 1.0, 'carpet', tint=.50, contrast=.8, keep=.25, rough=(.97, .2), kind=5)
fp = np.clip(octaves(18, 381) - .7, 0, 1); hair = np.clip(noise(40, .7, 382) - 2.0, 0, 1) + np.clip(noise(.7, 40, 383) - 2.2, 0, 1); nx, ny = slopes(octaves(5, 384) * .012 + octaves(60, 385) * .10, 1.); put('enamel', 1.2, (.80 * (1 + .015 * wax))[..., None] * [1, 1, 1], np.dstack([nx, ny]), np.clip(.15 + .16 * fp + .20 * hair + .03 * wax, .06, 1), np.clip(.80 + octaves(16, 386) * .09, 0, 1), 0, 2)
pit = np.clip(noise(1.1, 1.1, 391) - 3.0, 0, 1); nx, ny = slopes(octaves(50, 392) * .10, 1.); put('chrome', .8, (.68 * (1 - .6 * pit) * (1 + .01 * wax))[..., None] * [1, .985, .95], np.dstack([nx, ny]), np.clip(.07 + .13 * fp + .18 * hair + .6 * pit, .04, 1), None, 1, 7)
b = octaves(7, 401) * .6 + noise(1, 1, 402) * .4; nx, ny = slopes(b * .10, 1.2); put('iron', .7, (.055 * (1 + .18 * octaves(40, 403)) + .05 * np.clip(octaves(24, 404) - 1.1, 0, 1))[..., None] * [1.08, .98, .90], np.dstack([nx, ny]), np.clip(.50 + .08 * wax + .05 * b, .2, 1), None, .35, 0)
b = noise(1.6, 1.6, 411); nx, ny = slopes(b * .035, 1.); put('plast', .5, (.80 * (1 + .012 * wax))[..., None] * [1, 1, 1], np.dstack([nx, ny]), np.clip(.40 + .10 * fp + .12 * hair, .1, 1)); fib = noise(9, .8, 421) * .5 + noise(.8, 7, 422) * .4 + noise(1, 1, 423) * .4; nx, ny = slopes(fib * .05 + np.sin(v * 2 * np.pi * 64) * .02, 1.); put('card', .8, np.array([.44, .315, .195]) * (1 + .055 * fib + .04 * wax)[..., None], np.dstack([nx, ny]), np.clip(.84 + .03 * fib, 0, 1))
nx, ny = slopes(octaves(70, 431) * .06, 1.); put('glaze', .6, .84 + 0 * np.dstack([u] * 3), np.dstack([nx, ny]), np.clip(.065 + .09 * fp + .10 * hair, .04, 1))
C_ = 4; R_ = (len(NAMES) + C_ - 1) // C_; A = np.zeros((Q * R_, Q * C_, 4), np.uint8); B = np.zeros((Q * R_, Q * C_, 3), np.uint8)
for i, (n, size, metal, kind) in enumerate(NAMES):
    c, nr, r, a = T[n]; at = (slice(i // C_ * Q, i // C_ * Q + Q), slice(i % C_ * Q, i % C_ * Q + Q)); A[at][..., :3] = np.round(enc(np.clip(c, 0, 1)) * 255); A[at][..., 3] = np.round(np.clip(a, 0, 1) * 254 + 1); nn = np.clip(nr, -.97, .97); B[at] = np.round(np.stack([nn[..., 0] * .5 + .5, nn[..., 1] * .5 + .5, r], -1).clip(0, 1) * 255); print(i, n, size, 'mean', np.round(c.mean((0, 1)), 3), 'rough', round(float(r.mean()), 2), 'slope', round(float(np.sqrt((nr ** 2).sum(-1).mean())), 2))
Image.fromarray(A).save(f'{OUT}/kit_a.webp', quality=80, method=4, exact=True, alpha_quality=80); Image.fromarray(B).save(f'{OUT}/kit_b.jpg', quality=84, subsampling=0); print(len(NAMES), os.path.getsize(f'{OUT}/kit_a.webp'), os.path.getsize(f'{OUT}/kit_b.jpg'))
open(f'{OUT}/../../js/kitmats.js', 'w').write('// Written by tools/county/kit.py: name, tile size in metres, metalness, kind (0 plain, 1 painted wood, 2 painted metal, 3 painted masonry, 4 cut-out, 5 cloth, 6 two colours, 7 bare metal, 8 varnished wood)\nexport const MATS = ' + str([list(n) for n in NAMES]).replace("'", '"') + ';\n')
W = 10; s = Image.new('RGB', (W * 200, (len(NAMES) + W - 1) // W * 200))
for i in range(len(NAMES)): s.paste(Image.fromarray(A[i // C_ * Q:i // C_ * Q + Q, i % C_ * Q:i % C_ * Q + Q, :3].copy()).resize((200, 200)), (i % W * 200, i // W * 200))
s.save(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'work/kit.png'))
