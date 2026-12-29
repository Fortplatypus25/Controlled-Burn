"""Builds Dry Fork county: hills, creek, roads, town, farms, fields, forests, fences and power lines, 4 x 4 km.
usage: python3 tools/county/county.py        -> game/assets/county/land.bin and county.json (and a picture of the map in tools/county/work)"""
import json, os, sys, zlib, struct, math
import numpy as np
from scipy import ndimage as ndi
from scipy.spatial import cKDTree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from noise import fbm, erode, sunbake, scatter, smooth, spline
from catalog import B
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, '../../game/assets/county'); WORK = os.path.join(HERE, 'work'); os.makedirs(OUT, exist_ok=True); os.makedirs(WORK, exist_ok=True)
import time, hashlib; T0 = time.time(); pr = lambda *a: print('%5.1f' % (time.time() - T0), *a, flush=True)
def kept(name, f, *a):  # slow steps are kept in work/ and only redone when what goes in changes
    m = hashlib.md5(open(os.path.join(HERE, 'noise.py'), 'rb').read()); [m.update(np.ascontiguousarray(x).tobytes()) for x in a]; p = os.path.join(WORK, name + '_' + m.hexdigest()[:12] + '.npy')
    if os.path.exists(p): return np.load(p)
    [os.remove(os.path.join(WORK, q)) for q in os.listdir(WORK) if q.startswith(name + '_') and q.endswith('.npy')]; r = f(*a); np.save(p, r); return r
def zpack(v): return zlib.compress(v, 6)
rng = np.random.default_rng(1994); pick = lambda *a: a[rng.integers(len(a))]
N, S, HALF = 2049, 2.0, 2048.0; ax = np.linspace(-HALF, HALF, N); X, Z = [a.astype(np.float32) for a in np.meshgrid(ax, ax)]; lerp = lambda a, b, t: a + (b - a) * t
SUN = np.array([-.82, .32, .47]); SUN /= np.linalg.norm(SUN); TOWN = 40.0
# land types (the game's shaders use the same numbers)
GRASS, LAWN, FOREST, DIRT, SOIL, CORN, WHEAT, STUBBLE, HAY, PASTURE, GRAVEL, ROCK, BED, PAVED, SOY, TALL = range(16)

def sample(h, x, z):
    x = np.clip((np.asarray(x) + HALF) / S, 0, N - 1.001); z = np.clip((np.asarray(z) + HALF) / S, 0, N - 1.001); i = x.astype(int); j = z.astype(int); u = x - i; v = z - j
    return (h[j, i] * (1 - u) + h[j, i + 1] * u) * (1 - v) + (h[j + 1, i] * (1 - u) + h[j + 1, i + 1] * u) * v

# ---------- creek ----------
creek = spline([(1390, -2140), (1200, -1650), (1240, -1250), (905, -915), (760, -600), (545, -330), (472, -20), (530, 240), (380, 520), (180, 690), (-20, 812), (-200, 850), (-335, 985), (-425, 1420), (-520, 1750), (-770, 2140)])
cw = np.interp(creek[:, 1], [-2140, -915, -20, 812, 2140], [66, 47, 33, 24.5, 12]); cw = np.minimum.accumulate(ndi.gaussian_filter1d(cw, 20))
ctree = cKDTree(creek); dq = kept('creek', lambda c: np.array(cKDTree(c).query(np.c_[X.ravel(), Z.ravel()], workers=-1)), creek); dc = dq[0]; ic = dq[1].astype(int); dc = dc.reshape(N, N).astype(np.float32); zc = cw[ic].reshape(N, N).astype(np.float32)
zf = lerp(zc, ndi.gaussian_filter(zc, 55), smooth(60, 260, dc))

# ---------- hills ----------
r = np.hypot(X * .9, Z); e = ((np.abs(X) / HALF) ** 6 + (np.abs(Z) / HALF) ** 6) ** (1 / 6); rr = np.maximum(np.hypot(X, Z), 1)
h = zf + 3.2 + 6.6 * (1 - np.exp(-dc / 420)) + lerp(4, 34, smooth(380, 1500, r)) * (fbm(X, Z, 1500, 3, 11) * .9 + .12) + lerp(2.2, 10, smooth(320, 1250, r)) * fbm(X, Z, 520, 4, 23) + .8 * fbm(X, Z, 130, 3, 37)
EDGE_PTS = np.vstack([spline(p, 20) for p in [[(-2048, 150), (-1600, 120), (-1150, -40)], [(1050, 60), (1270, 10), (1560, -70), (2048, -220)], [(200, -1120), (160, -1420), (290, -1740), (420, -2048)], [(-40, 1330), (90, 1640), (60, 2048)]]])
dp = cKDTree(EDGE_PTS).query(np.c_[X.ravel(), Z.ravel()], workers=-1)[0].reshape(N, N).astype(np.float32); vale = lerp(.10, 1, smooth(40, 620, dp + 70 * fbm(X, Z, 300, 2, 9)))
mount = vale * smooth(.58, 1.03, e + .16 * fbm(X, Z, 760, 4, 5)) * np.clip(.85 - .30 * X / rr - .32 * Z / rr, .42, 1.35) * smooth(90, 640, dc)
h = h + mount * (70 + 150 * np.clip(fbm(X, Z, 820, 6, 51, True) * .5 + .5, 0, 1) ** 1.25)
u_ = (h - zf - 3.4) / 2.2; h = lerp(h, zf + 3.4 + 2.2 * np.where(u_ > 8, u_, np.log1p(np.exp(np.minimum(u_, 8)))), smooth(40, 130, dc))  # no hollows below the creek
bump = lambda x, z, a, s: a * np.exp(-((X - x) ** 2 + (Z - z) ** 2) / (2 * s * s))
h = h + bump(-360, -1690, 62, 170) + bump(1500, 905, 58, 150) + bump(-820, 1560, 34, 190)
pr('hills'); h = kept('erode', lambda a, b: erode(a, 340000, 7, b), h.astype(np.float64), np.clip(.06 + mount * 1.5, 0, 1)).astype(np.float32); pr('erosion')
q = ((np.abs(X) / 335) ** 4 + (np.abs(Z) / 200) ** 4) ** .25; h = lerp(h, TOWN, smooth(1.4, 1.0, q))

# valley sides that lean back like real ones, joined softly to the hills
cv = zc + 3.0 + np.maximum(dc - 15 - 5 * fbm(X, Z, 90, 3, 92), 0) * (.42 + .30 * smooth(-.4, .5, fbm(X, Z, 160, 2, 93))); sm_ = np.clip(.5 + (cv - h) / 7, 0, 1); h = np.where(dc < 400, lerp(cv, h, sm_) - 3.5 * sm_ * (1 - sm_), h)

# ---------- places: name, x, z, yaw (deg, front towards the road), flat radius, layout ----------
SITES = [('Miller Farm', -600, -205, 0, 62, 'A'), ('Kessler Dairy', -930, 470, 90, 70, 'B'), ('Boone Place', -390, 600, 180, 58, 'C'), ('Tanner Horse Farm', 880, -260, -90, 62, 'H'), ('Hollis Orchard', 1050, 600, -90, 56, 'O'),
  ('Whitaker Farm', 770, 1010, 180, 62, 'A'), ('Lindqvist Farm', 300, 1130, 180, 60, 'B'), ('Old Sawyer Place', -770, 930, 0, 48, 'D'), ('Grady Farm', -250, -840, 180, 60, 'C'), ('Pruitt Farm', 470, -960, 180, 58, 'A'),
  ('Vance Ranch', -1010, -640, -90, 66, 'H'), ('Cole Homestead', 1420, 70, 180, 56, 'C'), ('Pine Ridge Trailer Park', -640, 95, 180, 74, 'T'), ('Starlite Drive-In', -440, 130, 180, 78, 'S'), ("Dale's Auto Salvage", 800, 95, 180, 60, 'J'),
  ('Route 9 Truck Stop', 1235, -35, 180, 62, 'K'), ('Creekside Campground', 1010, -1075, 120, 46, 'P'), ('Hatcher Gravel Pit', -1490, -330, 90, 60, 'Q'), ('Sutter Sawmill', -1400, 1130, 60, 56, 'W'), ('Fire Lookout', -360, -1690, 60, 13, 'L'), ('Radio Mast', 1500, 905, -90, 13, 'M'), ('Heron Pond', 660, 470, 0, 40, 'N'), ('Home', -176, 936, 90, 34, 'Y')]
for n, x, z, yaw, rad, k in SITES:
    d = np.hypot(X - x, Z - z)
    if k == 'N': wl = float(sample(ndi.gaussian_filter(h, 6), x, z)) - 1.0; POND = [x, z, 44, round(wl, 2)]; dd = d + 5 * fbm(X, Z, 38, 2, 77); h = np.where(dd < 62, np.minimum(h, lerp(wl - 2.2, h + .4, smooth(20, 60, dd))), h); continue
    if k == 'Q': h = h - 13 * smooth(74, 52, d + 6 * fbm(X, Z, 30, 2, 71)) - 5 * smooth(44, 38, d); continue
    # the yard runs out into the slope around it: the steeper the hillside, the wider the run-out; and a yard on a slope keeps a little of the slope itself
    hb = ndi.gaussian_filter(h, 10); m = float(sample(hb, x, z)); gy_, gx_ = [float(sample(g_, x, z)) for g_ in np.gradient(ndi.gaussian_filter(h, 24), S)]; tl = min(1, .045 / (math.hypot(gx_, gy_) + 1e-6)); plane = m + ((X - x) * gx_ + (Z - z) * gy_) * tl
    ring = d + 9 * fbm(X, Z, 46, 2, 63); out = rad * 1.75
    for _ in range(6): rg = (d > out - 6) & (d < out + 6); dh = float(np.abs(h - plane)[rg].max()); need = rad * .92 + max(rad * .83, 1.5 * dh / .40); out = min(max(out, need), rad * .92 + 190)
    pr('site', n, 'run-out', round(out), 'step', round(dh, 1)); h = lerp(h, plane, smooth(out, rad * .92, ring))

# ---------- roads ----------
CLS = {'hwy': (3.7, 1.8, 14, 34), 'main': (7, 0, 3, 5), 'street': (4.5, 0, 3, 5), 'back': (4, 0, 3, 5), 'county': (3.1, .8, 9, 16), 'lane': (1.8, .4, 6, 8), 'drive': (1.6, .2, 3, 5)}  # half width, shoulder, blend, smoothing
J = {'W': (-2048, 150), 'DW': (-1150, -40), 'HW': (-760, -60), 'TW': (-270, 0), 'E1': (-130, 0), 'C': (0, 0), 'D1': (130, 0), 'TE': (270, 0), 'RJ': (1050, 60), 'E': (2048, -220), 'MN': (0, -120), 'M1': (60, -820), 'M2': (200, -1120), 'MX': (420, -2048),
  'CS': (0, 120), 'K1': (-20, 640), 'K2': (-40, 1330), 'KX': (60, 2048), 'aw': (-270, -120), 'a1': (-130, -120), 'a2': (130, -120), 'ae': (270, -120), 'bw': (-270, 120), 'b1': (-130, 120), 'b2': (130, 120), 'be': (270, 120)}
EDGES = [('hwy', 'W', [(-1600, 120)], 'DW'), ('hwy', 'DW', [(-960, -72)], 'HW'), ('hwy', 'HW', [(-560, -38), (-330, 0), (-300, 0)], 'TW'), ('main', 'TW', [], 'E1'), ('main', 'E1', [], 'C'), ('main', 'C', [], 'D1'), ('main', 'D1', [], 'TE'),
  ('hwy', 'TE', [(300, 0), (400, 0), (540, 0), (640, -4), (830, 8)], 'RJ'), ('hwy', 'RJ', [(1270, 10), (1560, -70)], 'E'), ('street', 'C', [], 'MN'), ('county', 'MN', [(0, -160), (-14, -320), (-50, -540)], 'M1'), ('county', 'M1', [(140, -970)], 'M2'), ('county', 'M2', [(160, -1420), (290, -1740)], 'MX'),
  ('street', 'C', [], 'CS'), ('county', 'CS', [(0, 160), (22, 400)], 'K1'), ('county', 'K1', [(-62, 760), (-88, 880), (-112, 1120)], 'K2'), ('county', 'K2', [(90, 1640)], 'KX'),
  ('county', 'HW', [(-792, -400), (-868, -800), (-620, -1010), (-240, -935)], 'M1'), ('county', 'DW', [(-1130, 330), (-1010, 650), (-720, 740), (-350, 690)], 'K1'), ('county', 'RJ', [(1010, -330), (1040, -640), (925, -880), (560, -1070)], 'M2'), ('county', 'RJ', [(1145, 400), (1190, 800), (930, 1120), (480, 1240)], 'K2')]
for a, b in [('aw', 'a1'), ('a1', 'MN'), ('MN', 'a2'), ('a2', 'ae'), ('bw', 'b1'), ('b1', 'CS'), ('CS', 'b2'), ('b2', 'be'), ('aw', 'TW'), ('TW', 'bw'), ('a1', 'E1'), ('E1', 'b1'), ('a2', 'D1'), ('D1', 'b2'), ('ae', 'TE'), ('TE', 'be')]: EDGES.append(('back', a, [], b))
hs = ndi.gaussian_filter(h, 11); NH = {k: TOWN if abs(p[0]) < 280 and abs(p[1]) < 130 else float(sample(hs, *p)) for k, p in J.items()}
roads = []
def gs(y, s):  # gaussian smoothing that keeps both ends where they are
    n = min(len(y) - 1, int(4 * s)); return ndi.gaussian_filter1d(np.r_[2 * y[0] - y[n:0:-1], y, 2 * y[-1] - y[-2:-n - 2:-1]], s)[n:n + len(y)]
def profile(P, cls, a=None, b=None):
    y = ndi.gaussian_filter1d(sample(h, P[:, 0], P[:, 1]).astype(float), CLS[cls][3] / 2, mode='nearest'); s = np.arange(len(P)) * 2.0
    if a is not None: y += (a - y[0]) * smooth(70 if len(P) > 70 else len(P), 0, s)
    if b is not None: y += (b - y[-1]) * smooth(70 if len(P) > 70 else len(P), 0, s[::-1])
    d, i = ctree.query(P); near = (d < 150) & (cls not in ('lane', 'drive')); y[near] = np.maximum(y[near], (cw[i] + 5.6 - .8 * smooth(14, 120, d) - 5 * smooth(40, 150, d))[near]); y = gs(y, 3 if cls in ('lane', 'drive') else 6)
    if cls in ('main', 'street', 'back'): y[:] = TOWN
    if a is not None: y[0] = a
    if b is not None: y[-1] = b
    return y
def road(cls, P, y0=None, y1=None, **k): P = np.asarray(P, float); y = profile(P, cls, y0, y1); roads.append(dict(c=cls, p=np.c_[P, y], **k)); return roads[-1]
for c, a, mid, b in EDGES: road(c, spline([J[a]] + mid + [J[b]]), NH[a], NH[b], a=a, b=b)
def near_road(x, z, kinds=('hwy', 'county', 'main', 'street', 'back')):
    best = None
    for R in roads:
        if R['c'] not in kinds: continue
        P = R['p']; d = np.hypot(P[:, 0] - x, P[:, 1] - z); i = int(d.argmin())
        if best is None or d[i] < best[0]: t = P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]; best = (d[i], P[i], t[:2] / np.hypot(*t[:2]), R)
    return best
rot = lambda yaw: (math.sin(math.radians(yaw)), math.cos(math.radians(yaw)))
def loc(x, z, yaw, lx, lz): s, c = rot(yaw); return x + lx * c + lz * s, z - lx * s + lz * c
GATES = {}
def climb(p, q, grade=.13, st=8.0, pad=240):  # the cheapest way up a mountain for a lane: long climbs turn into switchbacks by themselves
    import heapq
    x0, z0 = min(p[0], q[0]) - pad, min(p[1], q[1]) - pad; nx, nz = int((max(p[0], q[0]) + pad - x0) / st) + 1, int((max(p[1], q[1]) + pad - z0) / st) + 1; gx, gz = np.meshgrid(x0 + np.arange(nx) * st, z0 + np.arange(nz) * st)
    e = sample(ndi.gaussian_filter(h, 2), gx.clip(-2040, 2040), gz.clip(-2040, 2040)); bad = sample(dc, gx.clip(-2040, 2040), gz.clip(-2040, 2040)) < 60; K = [(a, b) for a in range(-3, 4) for b in range(-3, 4) if (a or b) and math.gcd(a, b) == 1]
    s0 = (int((p[1] - z0) / st), int((p[0] - x0) / st)); t0 = (int((q[1] - z0) / st), int((q[0] - x0) / st)); best = {(s0, 0): 0}; pq = [(0, s0, 0)]; came = {}
    while pq:
        c, u, dr_ = heapq.heappop(pq)
        if u == t0: break
        if c > best.get((u, dr_), 1e18): continue
        for i_, (a, b) in enumerate(K):
            v = (u[0] + a, u[1] + b)
            if not (0 <= v[0] < nz and 0 <= v[1] < nx) or bad[v]: continue
            L = st * math.hypot(a, b); g_ = abs(float(e[v] - e[u])) / L; turn = 0
            if dr_: a0, b0 = K[dr_ - 1]; co = (a * a0 + b * b0) / math.hypot(a, b) / math.hypot(a0, b0); turn = 0 if co > .9 else 6 * (1 - co) + (40 if co < -.2 else 0)
            n = c + L * (1 + (g_ / grade) ** 3 * 1.5) + turn; k_ = (v, i_ + 1)
            if n < best.get(k_, 1e18): best[k_] = n; came[k_] = (u, dr_); heapq.heappush(pq, (n, v, i_ + 1))
    way = [(u, dr_)]
    while way[-1] in came: way.append(came[way[-1]])
    w_ = np.array([(x0 + b * st, z0 + a * st) for (a, b), _ in way[::-1]]); w_[0] = p; w_[-1] = q; sm = w_.copy()
    for _ in range(2): sm[1:-1] = (sm[:-2] + sm[1:-1] * 2 + sm[2:]) / 4
    pr('climb', len(w_), 'length', round(float(np.hypot(*np.diff(sm, axis=0).T).sum()))); return [tuple(a) for a in sm]
for n, x, z, yaw, rad, k in SITES:  # a lane from the nearest road into each yard
    if k == 'N': continue
    g = loc(x, z, yaw, 0, {'L': 5, 'M': 5, 'Q': 30, 'T': 40, 'S': 60}.get(k, 14)); d, p, t, _ = near_road(*g, ('hwy', 'county')); m = (np.array(g) + p[:2]) / 2; nrm = np.array([-t[1], t[0]]); nrm *= np.sign(np.dot(nrm, np.array(g) - p[:2])); c1 = p[:2] + nrm * min(18, d * .4)
    pts = [tuple(p[:2]), tuple(c1)]; f = np.array(loc(x, z, yaw, 0, rad * .8 if k not in 'LM' else 14))
    if k == 'Y': pts += [tuple((c1 + f) / 2 + nrm[::-1] * 5)]
    elif d > 60: pts += [tuple((c1 + f) / 2 + nrm[::-1] * rng.uniform(-1, 1) * min(20, d * .1))]
    if np.hypot(*(f - np.array(g))) > 8 and d > 30: pts.append(tuple(f))
    pts.append(g)
    if k in 'LMW': pts = climb(p[:2], g)
    GATES[n] = pts[0]; road('lane' if k not in 'KST' else 'county', spline(pts), float(p[2]), None, site=n)

# ---------- bridges ----------
builds, props, cars, fences, trees_extra = [], [], [], [], []
def put(kind, x, z, yaw=0, **k): builds.append(dict(k=kind, x=round(float(x), 2), z=round(float(z), 2), r=round(float(yaw) % 360, 1), **k)); return builds[-1]
def prop(kind, x, z, yaw=0, y=None, **k): props.append(dict(k=kind, x=round(float(x), 2), z=round(float(z), 2), r=round(float(yaw) % 360, 1), **({} if y is None else {'y': round(float(y), 2)}), **k))
def car(kind, x, z, yaw=0, **k): cars.append(dict(k=kind, x=round(float(x), 2), z=round(float(z), 2), r=round(float(yaw) % 360, 1), **k))
bridges = []
for R in roads:
    P = R['p']; d, i = ctree.query(P[:, :2]); j = int(d.argmin())
    if d[j] < 2.2 and R['c'] in ('hwy', 'county'):
        t = P[min(j + 3, len(P) - 1)] - P[max(j - 3, 0)]; k = 'bridge_hwy' if R['c'] == 'hwy' else 'bridge_cov' if P[j, 1] > 0 else 'bridge_plank'; L = B[k][1]; w = np.abs(np.arange(len(P)) - j) * 2 <= L / 2 + 5; P[w, 2] = P[j, 2]; s = np.arange(len(P)) * 2.; z0 = P[j, 2]; far = np.clip((np.abs(s - s[j]) - L / 2 - 5) / 50, 0, 1); P[:, 2] = np.where(far < 1, z0 + (P[:, 2] - z0) * far * far * (3 - 2 * far), P[:, 2])
        put(k, P[j, 0], P[j, 1], math.degrees(math.atan2(t[0], t[1])), y=round(float(P[j, 2]), 2)); bridges.append((P[j, 0], P[j, 1], L)); R['bridge'] = [j, L]
print('bridges', [b['k'] for b in builds])

pr('roads')
# ---------- grade the land to the roads, then cut the creek ----------
RP = np.vstack([np.c_[R['p'], np.full((len(R['p']), 4), CLS[R['c']]), np.full(len(R['p']), i)] for i, R in enumerate(roads)]); rt = cKDTree(RP[:, :2]); dr, ir = rt.query(np.c_[X.ravel(), Z.ravel()], workers=-1, distance_upper_bound=60); ok = np.isfinite(dr); hit = RP[np.where(ok, ir, 0)]
dr = np.where(ok, dr, 60).reshape(N, N); ry = hit[:, 2].reshape(N, N); hw = np.where(ok, hit[:, 3], 0).reshape(N, N); sh = np.where(ok, hit[:, 4], 0).reshape(N, N); bl = np.where(ok, hit[:, 5], 1).reshape(N, N)
fw = hw + sh + .9; w = (1 - smooth(fw, fw + bl, dr)) * smooth(8, 12, dc); ditch = .5 * np.exp(-((dr - fw - 1.7) / 1.1) ** 2) * (sh > .7) * smooth(1.05, 1.2, q); crown = -.02 * np.minimum(dr, fw) * (q > 1.1)
h = np.where(dr < 60, lerp(h, ry + crown, w) - ditch * smooth(14, 40, dc), h)
ch = zc - 1.0 + 1.0 * (np.minimum(dc, 6) / 5) ** 2 + 3.6 * smooth(5, 15 + 3 * fbm(X, Z, 60, 2, 91), dc) + 900 * smooth(15, 40, dc); h = np.minimum(h, ch)
h = np.clip(h, 1, 505).astype(np.float32)
gz, gx = np.gradient(h, S); slope = np.hypot(gx, gz)
for R in roads:
    if (R.get('a'), R.get('b')) in (('M2', 'MX'), ('W', 'DW')) or R.get('site') == 'Fire Lookout': k_ = int(np.abs(np.diff(R['p'][:, 2])).argmax()); pr(R.get('a'), R.get('site'), k_, len(R['p']), R['p'][max(0, k_ - 6):k_ + 6].round(1).tolist())
pr('height', h.min(), h.max(), 'steepest roads', sorted([(round(float(np.abs(np.diff(R['p'][:, 2])).max() / 2), 2), R['c'], R.get('site') or (R['a'], R['b'])) for R in roads], key=lambda a: -a[0])[:8])

# ---------- town ----------
F = 10.6  # building fronts on Main Street
def row(x, z, yaw, names, d):
    for n in names:
        if isinstance(n, (int, float)): x += d * n; continue
        w, dp = B[n]; put(n, x + d * w / 2, z + (dp / 2 if yaw == 180 else -dp / 2), yaw, row=1); x += d * w
row(-8, F, 180, ['hardware', 'video', 'barber', 'pharmacy', 'tavern', 'thrift', 4, 'paper', 'antiques'], -1); row(8, F, 180, ['bank', 'realty', 'theatre', 'arcade', 'tvrepair', 'bakery'], 1)
put('diner', 101, 27, 180); put('grocery', -76, -76); put('postoffice', -17, -17.6); put('laundromat', -14.8, -52, 90); put('firehouse', -16.4, -92, 90); put('courthouse', 65, -90); put('sheriff', 115.8, -94, 90)
put('motel', 206, -66); put('gasstore', 171, 45, 180); put('canopy', 171, 26, 180); put('garage', 214, 40, 180); put('coop', 146, 88, -90); put('elevator', 176, 92, -90)
for i, (x, z) in enumerate([(193, 82), (193, 92), (203, 82), (203, 92)]): put('grainbin', x, z, 90 * i)
put('church', -161, -40); put('school', -202, 62, 180); put('watertower', -112, -99)
# homes on the back streets
HOMES = ['ranch1', 'ranch2', 'bungalow1', 'bungalow2', 'cape', 'farmhouse3', 'farmhouse1']; homes = []
def home(x, z, yaw, kind=None, drive=True, town=True):
    kind = kind or pick(*HOMES); w, d = B[kind]; b = put(kind, x, z, yaw, home=1, v=int(rng.integers(1000))); homes.append(b); side = pick(-1, 1); L = lambda a, c: loc(x, z, yaw, a, c); gx_ = side * (w / 2 + 3.4)
    if drive:
        if rng.random() < .45 and w < 14: p = L(gx_ + side * .6, -d / 2 + 1); put(pick('garage1', 'carport'), *p, yaw)
        car(pick('sedan', 'pickup', 'wagon', 'van', 'pickup', 'sedan'), *L(gx_, d / 2 + rng.uniform(-1, 3)), yaw + pick(0, 180)) if rng.random() < .7 else None
    prop('mailbox', *L(gx_ - side * 2.6, d / 2 + (8.2 if town else 9)), yaw); prop('trashcan', *L(-side * (w / 2 + .8), -d / 2 + 1.5), 0)
    if rng.random() < .55: prop('propane', *L(-side * (w / 2 + 2.6), rng.uniform(-3, 0)), yaw)
    if rng.random() < .4: prop('dish', *L(-side * (w / 2 + 3.5), -d / 2 - 2), yaw + rng.uniform(-20, 20))
    if rng.random() < .35: prop('picnic', *L(rng.uniform(-4, 4), -d / 2 - 6), rng.uniform(0, 360))
    if rng.random() < .3: prop('clothesline', *L(rng.uniform(-5, 5), -d / 2 - 9), yaw)
    if rng.random() < .3: put('shed', *L(-side * (w / 2 + 1), -d / 2 - 8), yaw + 90 * side)
    if rng.random() < .3: prop('tyreswing', *L(side * 6, -d / 2 - 11), yaw); 
    for _ in range(rng.integers(1, 4)): trees_extra.append((*L(pick(-1, 1) * rng.uniform(w / 2 + 3, w / 2 + 8), rng.uniform(-d / 2 - 14, d / 2 + 6)), pick(0, 0, 1, 1, 3, 5), rng.uniform(.6, .95)))
    return b, side, gx_
blocked = lambda x, l, m=13: any(abs(x - a) < m for a in l)
for z, yaw, xs, skip in [(-146, 0, range(-250, 262, 27), [-270, -130, 0, 130, 270]), (-97, 180, range(-248, -140, 27), []), (-97, 180, range(152, 262, 27), []), (146, 180, range(-112, 262, 27), [0, 130, 270]), (97, 0, list(range(-110, -16, 27)) + list(range(20, 118, 27)), [0])]:
    for x in xs:
        if not blocked(x, skip): x += rng.uniform(-2, 2); b, side, gx_ = home(x, z + rng.uniform(-1.5, 1.5) * (1 if yaw == 0 else -1), yaw); road('drive', spline([(x + (gx_ if yaw == 0 else -gx_), (z // 1 + (22 if yaw == 0 else -22))), (x + (gx_ if yaw == 0 else -gx_), z)]), TOWN, TOWN)
for x, z, yaw in [(-306, -30, 0), (-306, 32, 180), (318, -34, 0), (322, 36, 180), (-296, -86, 90), (-296, 84, 90), (296, 70, -90), (296, -80, -90)]: home(x, z, yaw)
# lots (paved or gravel rectangles): x, z, w, d, yaw, kind, stall rows
lots = [(-76, -35, 88, 42, 0, 'asphalt', 3), (101, 33, 44, 44, 0, 'asphalt', 1), (206, -36, 60, 46, 0, 'asphalt', 1), (190, 33, 78, 44, 0, 'concrete', 0), (-108, 30, 28, 38, 0, 'asphalt', 2), (-202, 30, 90, 36, 0, 'asphalt', 1), (-161, -14, 30, 8, 0, 'asphalt', 0), (183, 88, 90, 42, 0, 'gravel', 0), (-50, 44, 84, 20, 0, 'gravel', 0), (38, 50, 62, 18, 0, 'gravel', 0), (-16, -72, 18, 12, 0, 'asphalt', 0), (111, -72, 22, 26, 0, 'asphalt', 1)]
# square: monument, paths, benches
SQ = (65, -44); prop('memorial', *SQ); prop('gazebo', 96, -44); prop('flagpole', 65, -72)
for a in range(0, 360, 45): prop('bench', SQ[0] + 8.5 * math.sin(math.radians(a + 22)), SQ[1] + 8.5 * math.cos(math.radians(a + 22)), a + 22 + 180)
for x, z in [(20, -22), (20, -66), (38, -20), (90, -20), (112, -22), (112, -52), (24, -44), (36, -70), (94, -68), (84, -62)]: trees_extra.append((x, z, pick(0, 1, 1), rng.uniform(.85, 1.1)))
for x in range(-248, 260, 24):
    if not blocked(x, [-270, -130, 0, 130, 270], 9):
        for s in (-1, 1): prop('streetlamp', x + 12 * (s > 0), s * 8.1, 0 if s < 0 else 180)
for x, z, s in [(-9.5, 9.6, 180), (9.5, -9.4, 0), (-139, -9.4, 0), (139, 9.6, 180)]: prop('phonebooth', x, z, s)
for x in (-30, -52, -84, 24, 56): prop('bench', x, 9.7, 180); prop('trashcan', x + 1.7, 9.6)
for x, z in [(-20, 9.8), (34, 9.8), (-12.5, -10)]: prop('newsbox', x, z, 180 if z > 0 else 0)
for x, z in [(-124, 8.3), (8.6, -8.2), (124, -8.3), (-60, -8.3), (60, 8.3)]: prop('hydrant', x, z)
for a in (-130, 130, -270, 270):
    for s in (-1, 1): prop('stopsign', a + s * 5.4, s * 8.6 * 1, 90 + 90 * s)
for z in (-120, 120):
    for s in (-1, 1): prop('stopsign', s * 6.0, z + s * -5.4, 90 * s)
prop('trafficlight', 0, 0); prop('banner', -20, 0); prop('townsign', -352, -7.5, -90); prop('townsign', 352, 7.5, 90); prop('billboard', -520, 26, -70); prop('billboard', 700, 30, 80); prop('motelsign', 176, -14, 0); prop('gassign', 150, 14, 0); prop('dinersign', 121, 15, 0); prop('drivein', -372, 18, 0); prop('billboard', -1300, 90, -80); prop('billboard', 1620, -50, 80)
for x in (164.5, 171, 177.5): prop('gaspump', x, 26, 90)
prop('icebox', 180.6, 40.3, 180); prop('vending', 162.6, 40.2, 180); prop('payair', 186, 20, 0); prop('dumpster', -40, 38, 0); prop('dumpster', 50, 45, 90); prop('dumpster', -98, -86, 90); prop('dumpster', 120, 42, 90); prop('dumpster', 228, -76, 0)
for i, x in enumerate([224, 226, 228]): prop('tyres', x, 47 + i % 2, 40 * i)
for x, z in [(-70, 40), (-20, 41), (30, 47), (60, 46)]: prop('crates', x, z, rng.uniform(0, 90)); prop('barrel', x + 3, z + 1)
for x, z in [(156, 74), (158, 76), (157, 102), (186, 101), (208, 100)]: prop('pallets', x, z, rng.uniform(0, 90))
# parked cars in town
for x in range(-118, 124, 7):
    for s in (-1, 1):
        if abs(x) > 14 and rng.random() < .46 and not (s < 0 and -30 < x < -4): car(pick('sedan', 'pickup', 'wagon', 'van', 'sedan', 'pickup', 'sheriff' if rng.random() < .1 else 'sedan'), x, s * 5.8, 90 if s > 0 else -90)
for x, z, n, yaw, p in [(-112, -28, 24, 0, .5), (-112, -41, 24, 180, .35), (84, 45, 11, 0, .55), (182, -50, 17, 180, .4), (-119, 22, 8, 180, .5), (-240, 24, 26, 0, .3), (103, -64, 6, 0, .6)]:
    for i in range(n):
        if rng.random() < p: car(pick('sedan', 'pickup', 'wagon', 'van', 'sedan', 'pickup'), x + i * 3, z, yaw)
car('sheriff', 104, -82, 90); car('sheriff', 104, -76, 90); car('bus', -238, 34, 90); car('bus', -224, 34, 90); car('truck', 158, 96, 0); car('pickup', 206, 28, 160); car('sedan', 214, 27, 175); car('wagon', 222, 27, 185); car('pickup', 171, 21, 90)

# ---------- farms and other places ----------
yards = []
for n, x, z, yaw, rad, k in SITES:
    L = lambda a, b: loc(x, z, yaw, a, b); P = lambda kind, a, b, t=0, **o: put(kind, *L(a, b), yaw + t, site=n, **o); O = lambda kind, a, b, t=0, **o: prop(kind, *L(a, b), yaw + t, **o); V = lambda kind, a, b, t=0: car(kind, *L(a, b), yaw + t)
    def hm(kind, a, b, t=0): b_ = P(kind, a, b, t, home=1, v=int(rng.integers(1000))); homes.append(b_)
    if k in 'ABCDHO':
        yards.append((x, z, rad)); O('mailbox', 4, rad * .95); O('propane', -34, 20); 
        if k != 'D': O('dish', -14, 2)
    if k == 'A': hm('farmhouse1', -22, 16); P('garage1', -37, 10); P('barn1', 16, -16); P('silo1', 27.5, -22); P('silo1', 27.5, -30); P('machshed', -12, -34); P('coopchick', -36, -12, 90); O('windpump', 6, 8); P('grainbin', 36, 0); P('grainbin', 36, 9); P('hayshed', 36, -42, 90); V('pickup', -8, 14, 20); V('tractor', -4, -22, 160); O('trough', 4, -34, 10)
    if k == 'B': hm('farmhouse2', -26, 18); P('barn3', 12, -10, 90); P('silo2', 28, -20); P('silo2', 36.5, -20); P('polebarn', -14, -40, 90); P('machshed', 40, 8, -90); P('coopchick', -38, -8, 90); O('windpump', -6, 12); P('shed', -40, 8); V('pickup', 0, 18, 100); V('tractor', 26, 6, -70); V('truck', 8, -26, 90); O('trough', -34, -22, 80)
    if k == 'C': hm('farmhouse3', -20, 14); P('barn2', 14, -12); P('silo1', 24.5, -18); P('machshed', -14, -28); P('grainbin', 32, 2); P('coopchick', -32, -6, 90); O('windpump', 4, 6); V('wagon', -9, 16, 5); V('tractor', 2, -20, 40); P('garage1', -32, 12)
    if k == 'H': hm('farmhouse2', -24, 16); P('barn2', 10, -10); P('barn2', 28, -10); P('hayshed', 42, -30, 90); P('garage1', -39, 12); P('shed', -30, -12); V('pickup', -8, 16, 60); V('truck', 20, 14, 95); O('trough', 6, -30, 0); O('trough', 26, -30, 0)
    if k == 'O': hm('farmhouse1', -20, 14); P('barn3', 14, -10); P('shed', 6, 24, 90); O('crates', 9, 26); O('crates', 11.5, 27, 30); P('garage1', -34, 8); V('pickup', 0, 20, 90); V('tractor', -6, -14, 20)
    if k == 'D': P('farmhouse3', -14, 10, 4, old=1); P('barn2', 12, -8, -3, old=1); P('shed', -22, -10, 20, old=1); O('windpump', 2, 14); V('wreck', 6, 12, 130); V('wreck', -4, -18, 30)
    if k == 'T':
        yards.append((x, z, 60)); j = 0
        for a, b in [(-46, 22), (-46, 4), (-46, -14), (-46, -32), (46, 22), (46, 4), (46, -14), (46, -32), (-14, -52), (14, -52)]:
            t = 90 if a < -20 else -90 if a > 20 else 0; b_ = P('trailer1' if j % 2 else 'trailer2', a, b, t + rng.uniform(-6, 6), home=1, v=int(rng.integers(1000))); homes.append(b_); j += 1; sgn = 1 if a < 0 else -1
            if t: V(pick('sedan', 'pickup', 'wagon', 'van'), a + sgn * 9, b + 5, 90 + rng.uniform(-10, 10)); O('propane', a - sgn * 1, b - 7); O(pick('picnic', 'bbq', 'dish', 'tyres', 'lawnchairs'), a + sgn * 7, b - 4, rng.uniform(0, 360))
        O('mailboxes', 8, 58); O('campsign', -9, 66, 0, txt='Pine Ridge Trailer Park'); O('dumpster', 26, 44, 20); O('swingset', 0, -20)
    if k == 'S':
        P('screen', 0, -56); P('snackbar', 0, 18, 180); O('campsign', 14, 74, 0, txt='Starlite Drive-In'); yards.append((x, z, 70))
        for rr_ in (-22, -10, 2):
            for a in range(-7, 8):
                if a and rng.random() < .8: O('speakerpost', a * 6.4, rr_ + a * a * .16)
                if a and rng.random() < .13: V(pick('sedan', 'pickup', 'wagon'), a * 6.4 + 2.6, rr_ + a * a * .16 + 2, 180)
    if k == 'J':
        yards.append((x, z, 56)); P('cabin', -24, 26, 90); O('campsign', 0, 60, 0, txt="Dale's Auto Salvage"); P('machshed', 26, 24, -90); fences.append(('chain', [L(a, b) for a, b in [(-8, 50), (-46, 50), (-46, -46), (46, -46), (46, 50), (8, 50)]]))
        for a in range(-36, 40, 9):
            for b in (-38, -24, -8):
                if rng.random() < .8: V('wreck', a + rng.uniform(-1, 1), b + rng.uniform(-1, 1), pick(0, 90, 180, 12, 100))
        for a, b in [(-30, 4), (-26, 8), (30, 6), (34, 2), (10, 6)]: O('tyres', a, b, a * 9)
        for a in range(6): O('barrel', -36 + a * 1.1, 36 + (a % 2), 0)
    if k == 'K':
        P('truckstop', 0, -20); P('canopy2', 0, 8); yards.append((x, z, 50)); O('truckstopsign', 30, 28); [O('gaspump', a, 8, 90) for a in (-7, 0, 7)]; V('semi', -34, -4, 0); V('semi', -40, -6, 0); V('semi', 36, -10, 180); V('pickup', 7, 3, 90); V('sedan', -10, -9, 0); V('van', 6, -9, 0); O('phonebooth', 14, -11.6); O('icebox', -9, -12.4); O('vending', -6.6, -12.5); O('dumpster', 20, -34, 0); O('barrel', 23, -32)
    if k == 'P':
        O('campsign', 10, 40, 0, txt='Creekside Campground'); P('cabin', -22, 12, 40); 
        for a, b, t in [(-6, -14, 20), (14, -10, -30), (24, 8, 200), (4, -30, 80)]: O('tent', a, b, t); O('campfire', a + 4, b + 3); O('picnic', a - 4, b + 2, t)
        V('wagon', 6, 12, 80); V('van', 18, -20, 30)
    if k == 'Q': P('machshed', 34, 30, 60); O('conveyor', -6, 4, 30); [O('gravelpile', a, b, a * 7, s=s_) for a, b, s_ in [(-20, 0, 1.2), (-10, -20, 1), (12, -14, 1.4), (24, 4, .9)]]; V('truck', 10, 14, 40); O('barrel', 28, 22); O('barrel', 29, 23)
    if k == 'W': P('sawmill', 0, -12); P('cabin', -30, 16, 60); [O('logs', a, b, t) for a, b, t in [(-24, -20, 10), (-24, -28, 12), (24, 10, 90), (32, 10, 92), (28, -24, 40)]]; [O('lumber', a, b, 5 * a) for a, b in [(-8, 6), (-4, 9), (10, 6), (14, 9)]]; V('truck', 4, 14, 100); V('pickup', -18, 14, 60); O('sawdust', 20, -10)
    if k == 'L': P('lookout', 0, 0)
    if k == 'Y':  # where the game begins: a barn house, and a garage of its own for the old pickup
        yards.append((*L(5, 7), 23)); homes.append(P('barnhouse', -11, -8, home=1, v=77)); P('garagehome', 11.5, -7); P('coopchick', 5, -27); P('shed', 21, -20, -90); O('mailbox', 4, 60); O('propane', -20, -6); O('dish', -19, -17); O('windpump', -4, -25); O('clothesline', -13, -25, 8); O('tyreswing', -24, 10, 30); O('picnic', -20, 5, 20); O('tyres', 17.6, -4.5); O('barrel', 17.4, -9); O('barrel', 17.9, -10); O('trough', 9, -21, 10); O('barrow', 3.6, -17, 70); O('campfire', -14, 14); O('crates', 17.8, -13, 20); O('bbq', -4.2, -18.5, 200)
        for a, b, t, z_ in [(-24, 9, 1, 1.35), (24, 14, 0, 1.15), (-29, -14, 0, 1.0), (-8, -31, 5, .95), (-15, -32, 5, .9), (-1, -33, 5, 1.0), (27, -8, 2, 1.1), (30, 2, 1, .9)]: trees_extra.append((*L(a, b), t, z_))
        fences += [('board', [L(-5, 30), L(-34, 30), L(-36, -8), L(-33, -38), L(30, -38), L(35, -6), L(33, 30), L(5, 30)])]
    if k == 'M': P('mast', 0, 0); P('shed', 6, 2, 90); fences.append(('chain', [L(a, b) for a, b in [(2, 8), (-7, 8), (-7, -7), (10, -7), (10, 8), (5, 8)]]))
    if k == 'N': prop('dock', x - 38, z + 4, 90, y=POND[3] + .35); prop('rowboat', x - 26, z + 9, 60, y=POND[3])
for a, b in [(-6, -14), (6, -17), (-9, -22), (3, -25), (-3, -30), (10, -28), (-12, -30), (12, -20)]: prop('grave', -196 + a * 1.4, -52 + b * .9, rng.uniform(-6, 6))
for gx0 in range(5):
    for gz0 in range(4): prop('grave', -206 + gx0 * 3.4 + rng.uniform(-.3, .3), -40 - gz0 * 5 + rng.uniform(-.3, .3), rng.uniform(-8, 8))
fences += [('iron', [(-184, -30), (-212, -30), (-212, -76), (-180, -76), (-180, -30), (-181, -30)])]
fences.append(('chain', [(-228, 150), (-240, 162), (-240, 214), (-160, 214), (-160, 162), (-172, 150)])); prop('backstop', -200, 158, 0); prop('bleachers', -178, 172, 60); prop('bleachers', -222, 172, -60); prop('swingset', -150, 86, 90); prop('hoop', -240, 50, 90); prop('flagpole', -186, 44)
# more homes strung along the county roads
def far(x, z, d): return all(math.hypot(x - s[1], z - s[2]) > d + s[4] * .6 for s in SITES) and all(math.hypot(x - b['x'], z - b['z']) > d * .55 for b in builds)
for R in list(roads):
    if R['c'] not in ('hwy', 'county') or R.get('site'): continue
    P = R['p']; i = int(rng.integers(40, 110))
    while i < len(P) - 30:
        t = P[i + 1, :2] - P[i - 1, :2]; t /= np.hypot(*t); s = pick(-1, 1); nrm = np.array([-t[1], t[0]]) * s; dist = CLS[R['c']][0] + rng.uniform(22, 34); p = P[i, :2] + nrm * dist; k = pick('ranch1', 'ranch2', 'farmhouse1', 'farmhouse3', 'trailer1', 'trailer2', 'cabin', 'cape', 'farmhouse2')
        if max(abs(p)) < 1720 and far(*p, 95) and abs(p[0]) + abs(p[1]) > 480 and dc[int((p[1] + HALF) / 2), int((p[0] + HALF) / 2)] > 60 and slope[int((p[1] + HALF) / 2), int((p[0] + HALF) / 2)] < .16:
            yaw = math.degrees(math.atan2(-nrm[0], -nrm[1])); m = float(sample(ndi.gaussian_filter(h[max(0, int((p[1] + HALF) / 2) - 30):int((p[1] + HALF) / 2) + 31, max(0, int((p[0] + HALF) / 2) - 30):int((p[0] + HALF) / 2) + 31], 4), -HALF + 60, -HALF + 60)); d = np.hypot(X - p[0], Z - p[1]); wgt = smooth(26, 12, d) * smooth(CLS[R['c']][0] + 1.5, CLS[R['c']][0] + 6, dr); h = lerp(h, m, wgt).astype(np.float32)
            b, side, gx_ = home(*p, yaw, k, town=False); g = loc(*p, yaw, gx_, dist - CLS[R['c']][0] + .5); road('drive', spline([g, loc(*p, yaw, gx_, 0)]), float(sample(h, *g)), m); yards.append((*p, 24)); b['far'] = 1; i += int(rng.integers(150, 230))
        else: i += 25
pr('homes', len(homes), 'buildings', len(builds), 'props', len(props), 'cars', len(cars))

for b in homes:
    if b.get('far') or b['k'].startswith('trailer') or abs(b['x']) > 262 or rng.random() > .62: continue
    w, d = B[b['k']]; L = lambda a, c: loc(b['x'], b['z'], b['r'], a, c); e_ = d / 2; k = pick('picket', 'picket', 'chain', 'hedge'); f = 11.5
    if k == 'chain' or rng.random() < .4: fences.append((k, [L(-w / 2, -e_ + 1), L(-12.6, -e_ + 1), L(-12.6, -e_ - 15), L(12.6, -e_ - 15), L(12.6, -e_ + 1), L(w / 2 + (6.5 if w < 16 else 0), -e_ + 1)] if w < 20 else [L(-12, -e_ - 15), L(12, -e_ - 15)]))
    else: fences.append((k, [L(-1, e_ + 7.5), L(-w / 2 - 1, e_ + 7.5), L(-w / 2 - 1, e_ - 2)])); fences.append((k, [L(1, e_ + 7.5), L(w / 2 + 1, e_ + 7.5), L(w / 2 + 1, e_ - 2)]))
BP = np.array([(b['x'], b['z'], math.hypot(*B[b['k']]) / 2) for b in builds]); db_, ib_ = cKDTree(BP[:, :2]).query(np.c_[X.ravel(), Z.ravel()], workers=-1); db_ = (db_ - BP[ib_, 2]).reshape(N, N); inlot = np.zeros((N, N), bool)
for x, z, w, d, yaw, k, st in lots: inlot |= (np.abs(X - x) < w / 2 + 3) & (np.abs(Z - z) < d / 2 + 3)
calm = smooth(6, 13, dr) * smooth(3, 9, db_) * ~inlot; h = np.where(q < 1.4, h + calm * (.32 * fbm(X, Z, 46, 2, 301) - .02), h).astype(np.float32); pr('town ground')

# ---------- land use on 2 m cells ----------
cc = (np.arange(2048) + .5) * 2 - HALF; CX, CZ = np.meshgrid(cc, cc); mid = lambda a: ((a[:-1, :-1] + a[1:, :-1] + a[:-1, 1:] + a[1:, 1:]) * .25).astype(np.float32)
RP = np.vstack([np.c_[R['p'][:, :2], np.full(len(R['p']), CLS[R['c']][0] + CLS[R['c']][1])] for R in roads]); rt = cKDTree(RP[:, :2]); d2, i2 = rt.query(np.c_[CX.ravel(), CZ.ravel()], workers=-1, distance_upper_bound=40); g = np.isfinite(d2); DR = np.where(g, d2 - RP[np.where(g, i2, 0), 2], 40).reshape(2048, 2048)
DC, SL, Q, MO, HH = mid(dc), mid(slope), mid(q), mid(mount), mid(h); E = mid(e); n1 = fbm(CX, CZ, 420, 4, 131); n2_ = fbm(CX, CZ, 90, 3, 151); n3 = fbm(CX, CZ, 22, 3, 171); BP = np.array([(b['x'], b['z'], math.hypot(*B[b['k']]) / 2) for b in builds]); bt = cKDTree(BP[:, :2]); db, ib = bt.query(np.c_[CX.ravel(), CZ.ravel()], workers=-1); DB = (db - BP[ib, 2]).reshape(2048, 2048)
pad = np.full((2048, 2048), 99., np.float32)
for x, z, rad in yards: pad = np.minimum(pad, np.hypot(CX - x, CZ - z) - rad)
for n, x, z, yaw, rad, k in SITES: pad = np.minimum(pad, np.hypot(CX - x, CZ - z) - rad * (1 if k not in 'LM' else 1.6))
RCK = np.hypot(CX - POND[0], CZ - POND[1])
forest = ((ndi.gaussian_filter(SL, 6) + .10 * n2_ > .21) | (MO + .22 * n2_ + .10 * n1 > .25) | ((n1 + .16 * n2_ > .25) & (Q > 2.0)) | ((DC < 34 + 12 * n2_) & (DC > 9) & (n2_ > -.25) & (Q > 1.05))) & (DR > 4.5) & (pad > 9) & (Q > 1.12) & (DB > 9) & (RCK > 58) & ~((n1 < -.34) & (MO < .8) & (SL < .3))
forest = ndi.binary_opening(forest, iterations=2)
seeds = np.array([(s[1], s[2], s[3]) for s in SITES if s[5] in 'ABCDHOTSJKNP'] + [(-1500, 420, 12), (-1500, -900, -18), (120, -440, -4), (260, 420, 8), (-150, 340, 3), (1500, 460, -14), (1500, -500, 22), (60, 1750, 6), (700, -1450, 30), (-1200, 1550, -20), (1100, 1450, 10), (-520, 1300, 14), (560, -420, 38), (-330, -430, 5)])
sid = cKDTree(seeds[:, :2]).query(np.c_[CX.ravel(), CZ.ravel()], workers=-1)[1].reshape(2048, 2048); pid = np.zeros((2048, 2048), np.int64); yaws = []
for i, (x, z, yaw) in enumerate(seeds):
    yaw = (yaw + rng.uniform(-7, 7)) % 90; yaws.append(yaw); m = sid == i; s, c = rot(yaw); u = (CX[m] - x) * c - (CZ[m] - z) * s; v = (CX[m] - x) * s + (CZ[m] - z) * c; cu = np.cumsum(rng.uniform(105, 185, 40)) - 2700 + rng.uniform(0, 100); cv = np.cumsum(rng.uniform(140, 250, 30)) - 2700 + rng.uniform(0, 100); pid[m] = 1 + (i * 60 + np.searchsorted(cu, u)) * 60 + np.searchsorted(cv, v)
allow = ~forest & (SL < .2) & (DR > 5) & (DC > 30) & (Q > 1.18) & (pad > 5) & (DB > 11) & (E < .80) & (RCK > 66) & (MO < .4); pid[~allow] = 0; same = (ndi.maximum_filter(pid, 5) == pid) & (ndi.minimum_filter(pid, 5) == pid) & (pid > 0); same = ndi.binary_opening(same, iterations=5); lab, n = ndi.label(same); area = np.bincount(lab.ravel(), minlength=n + 1); order = [i for i in np.argsort(-area) if i and area[i] > 1500][:250]
use = np.full((2048, 2048), GRASS, np.uint8); field = np.zeros((2048, 2048), np.uint8); use[(n1 * .6 + n2_ * .7 > .18)] = TALL
W0 = {CORN: .29, WHEAT: .15, STUBBLE: .07, HAY: .14, PASTURE: .20, SOY: .07, SOIL: .05, TALL: .03}; FL = [None]; sl = [None] + ndi.find_objects(lab)
for i in order:
    ys, xs_ = np.nonzero(lab[sl[i]] == i); cx = cc[xs_ + sl[i][1].start].mean(); cz = cc[ys + sl[i][0].start].mean(); yaw = yaws[int(sid[sl[i]][ys[0], xs_[0]])]; s, c = rot(yaw); X_ = cc[xs_ + sl[i][1].start] - cx; Z_ = cc[ys + sl[i][0].start] - cz; eu = np.ptp(X_ * c - Z_ * s); ev = np.ptp(X_ * s + Z_ * c)
    d = [(math.hypot(cx - s_[1], cz - s_[2]), s_[5], s_[0]) for s_ in SITES]; d.sort(); wt = dict(W0); kk = d[0][1] if d[0][0] < 330 else ''
    if kk == 'B': wt[PASTURE] += .5; wt[HAY] += .15
    if kk == 'H': wt[PASTURE] += .9
    if kk == 'O' and d[0][0] < 260: wt = {LAWN: 1}
    if kk == 'D': wt = {TALL: .6, GRASS: .4}
    if kk == 'Y' and d[0][0] < 240: wt = {WHEAT: .6, CORN: .25, HAY: .15}
    if area[i] > 9000: wt[PASTURE] = wt.get(PASTURE, 0) * .5
    if E[int((cz + HALF) / 2), int((cx + HALF) / 2)] > .7: wt[PASTURE] = wt.get(PASTURE, 0) + .3; wt[GRASS] = .5
    ks = list(wt); p = np.array([wt[a] for a in ks]); t = int(rng.choice(ks, p=p / p.sum())); m = lab[sl[i]] == i; use[sl[i]][m] = t; field[sl[i]][m] = len(FL); FL.append(dict(t=t, x=round(float(cx), 1), z=round(float(cz), 1), r=round(yaw + (90 if eu > ev else 0), 1), a=int(area[i] * 4), v=int(rng.integers(256)), near=d[0][2] if d[0][0] < 420 else ''))
pr('fields', len(FL) - 1, {k: sum(1 for f in FL[1:] if f['t'] == k) for k in range(16)})
use[forest] = FOREST; use[(Q < 1.16 + .10 * n2_) & (use != FOREST)] = LAWN; use[(DB < 13 + 3 * n3) & (use != FOREST)] = LAWN
for x, z, rad in yards: use[np.hypot(CX - x, CZ - z) + 14 * n2_ + 8 * n3 < rad * .62] = DIRT; use[np.hypot(CX - x, CZ - z) + 14 * n2_ + 9 * n3 < rad * .36] = GRAVEL
use[(DB < 2.0 + 1.5 * n3) & (use != GRAVEL)] = DIRT; use[(SL > .62) | ((SL > .45) & (n3 > .1))] = ROCK
s_ = SITES[17]; use[np.hypot(CX - s_[1], CZ - s_[2]) + 5 * n3 < 74] = GRAVEL; use[(np.hypot(CX - s_[1], CZ - s_[2]) < 80) & (SL > .4)] = ROCK
use[(DC < 9 + 2 * n3) | (RCK + 4 * n3 < 45)] = BED; use[(DC > 7) & (DC < 13 + 3 * n3) & (use != ROCK) & (use != FOREST)] = TALL
for x, z, w, d, yaw, k, st in lots: use[(np.abs(CX - x) < w / 2) & (np.abs(CZ - z) < d / 2)] = GRAVEL if k == 'gravel' else PAVED
use[(np.hypot(CX + 200, CZ - 172) < 14)] = DIRT

use[(field == 0) & (use == GRASS) & (ndi.distance_transform_edt(field == 0) < 2.6) & (n2_ + .5 * n3 > -.05)] = TALL; use[(use == GRASS) & (DR > 1.5) & (DR < 5) & (Q > 1.15) & (n2_ + .4 * n3 > .05)] = TALL

# ---------- fences round pastures, hay bales, animals ----------
from skimage import measure
herds, bales = [], []
fsl = [None] + ndi.find_objects(field)
for i, f in enumerate(FL):
    if not f or f['t'] not in (PASTURE, HAY, STUBBLE): continue
    q_ = fsl[i]; oy, ox = max(q_[0].start - 8, 0), max(q_[1].start - 8, 0); m = field[oy:q_[0].stop + 8, ox:q_[1].stop + 8] == i
    if f['t'] == PASTURE:
        a = np.nonzero(m); y0, x0 = max(a[0].min() - 2, 0), max(a[1].min() - 2, 0); sub = np.pad(ndi.binary_dilation(m[y0:a[0].max() + 3, x0:a[1].max() + 3]), 1).astype(float); cs = max(measure.find_contours(ndi.gaussian_filter(sub, 1), .5), key=len); cs = measure.approximate_polygon(cs, 1.1); pts = [(cc[0] + 2 * (p[1] - 1 + x0 + ox), cc[0] + 2 * (p[0] - 1 + y0 + oy)) for p in cs]
        horse = 'Horse' in f['near'] or 'Vance' in f['near']; fences.append(('board' if horse else 'wire', pts)); herds.append(dict(k='horse' if horse else pick('cow', 'cow', 'beef', 'beef', 'cow'), x=f['x'], z=f['z'], n=int(rng.integers(4, 7) if horse else rng.integers(7, 14)), f=i))
    if f['t'] in (HAY, STUBBLE):
        zz, xx = np.nonzero(ndi.binary_erosion(m, iterations=4)); pts = []
        for _ in range(900):
            if not len(zz): break
            j = rng.integers(len(zz)); p = (cc[xx[j] + ox], cc[zz[j] + oy])
            if all((p[0] - a) ** 2 + (p[1] - b) ** 2 > 24 ** 2 for a, b in pts): pts.append(p)
            if len(pts) >= min(26, f['a'] / 1300): break
        bales += [(round(a, 1), round(b, 1), int(f['r'] + rng.uniform(-25, 25)) % 360) for a, b in pts]
pr('fences', len(fences), 'bales', len(bales), 'herds', len(herds))

# ---------- trees ----------
P8 = lambda a: a.reshape(1024, 2, 1024, 2).mean((1, 3)); fr = P8(forest.astype(np.float32)); dens = fr * np.clip(.75 + .6 * P8(n2_), .25, 1); rad = np.where(P8(MO) > .3, 6.6, 5.2) + 1.8 * P8(n1) + 1.7 * P8(n2_); rad = np.maximum(rad, 3.7); dens = dens * np.clip(1.25 + 2.2 * P8(fbm(CX, CZ, 150, 3, 231)), .12, 1)  # thickets and clearings
tx, tz = scatter(dens.astype(np.float64), rad.astype(np.float64), 4.0, 5, 900000, HALF); tx -= HALF; tz -= HALF
ix = ((tx + HALF) / 2).astype(int); iz = ((tz + HALF) / 2).astype(int); hi = HH[iz, ix]; moi = MO[iz, ix]; a1 = fbm(tx[None], tz[None], 260, 3, 201)[0]; a2 = fbm(tx[None], tz[None], 60, 2, 211)[0]; u = rng.random(len(tx)); dci = DC[iz, ix]
sp = np.where(moi * 1.5 + a1 * .8 + .25 * a2 > .55, np.where(u < .62, 4, np.where(u < .9, 3, 2)), np.where(a1 > .25, np.where(u < .7, 3, 0), np.where(u < .42, 0, np.where(u < .74, 1, np.where(u < .88, 2, 6))))); sp = np.where(dci < 40, np.where(u < .5, 2, np.where(u < .8, 0, 6)), sp); sp = np.where(u > .985, 7, sp); sc = np.clip(rng.normal(.95, .15, len(tx)) + .45 * fbm(tx[None], tz[None], 110, 2, 241)[0], .45, 1.5)
T = [(x, z, k, s) for x, z, k, s in zip(tx, tz, sp, sc)]
free = (DR > 2.5) & (DB > 3.4) & (DC > 10) & (RCK > 50)
def sow(mask, n):
    zz, xx = np.nonzero(mask); j = rng.permutation(len(zz))[:n]; return zip(cc[xx[j]] + rng.uniform(-1, 1, len(j)), cc[zz[j]] + rng.uniform(-1, 1, len(j)))
out = ndi.distance_transform_edt(~forest) * 2; bare = (field == 0) & free & (use != LAWN) & (use != FOREST) & (use != PAVED) & (use != GRAVEL) & (Q > 1.17)
# the woods do not end like a wall: shrubs and saplings first, then low trees
for lo, hi, n, ks, ps, s0, s1, g in ((1, 7, 2600, [6, 6, 0, 2, 7], [.45, .2, .15, .17, .03], .4, .9, -.12), (6, 15, 1100, [6, 0, 2, 3], [.62, .13, .15, .10], .3, .7, .02), (14, 30, 420, [6, 3, 4, 2], [.55, .2, .15, .10], .25, .6, .10)):
    for x, z in sow(bare & (out > lo) & (out < hi) & (n3 + n2_ * .5 > g), n): T.append((x, z, int(rng.choice(ks, p=ps)), rng.uniform(s0, s1)))
# hedgerows between fields: bushes in long runs, now and then a grown tree
hedge = bare & (ndi.distance_transform_edt(field == 0) < 3.2) & (DR > 3) & (n2_ + .4 * n3 > .03)
for x, z in sow(hedge, 1500): T.append((x, z, int(rng.choice([6, 6, 7, 2], p=[.6, .25, .05, .10])), rng.uniform(.5, 1.0)))
for x, z in sow(hedge, 330): T.append((x, z, int(rng.choice([0, 1, 2], p=[.45, .38, .17])), rng.uniform(.8, 1.25)))
# groups of one kind, biggest in the middle, with bushes round them; a few grand old trees alone in the pastures
roam = free & ((use == GRASS) | (use == TALL) | (use == PASTURE)) & (Q > 1.2) & (out > 16); okc = lambda x, z: abs(x) < 2030 and abs(z) < 2030 and roam[int((z + HALF) / 2), int((x + HALF) / 2)]
for x, z in sow(roam & (n2_ > -.05) & ~((use == PASTURE) & (n3 < .1)), 230):
    m = 2 + min(12, int(rng.geometric(.26))); k0 = int(rng.choice([0, 1, 2, 3, 4], p=[.30, .30, .22, .11, .07])); R_ = 2.6 * math.sqrt(m) + 1.5
    for q_ in range(m + int(rng.integers(0, 7))):
        r = R_ * math.sqrt(rng.random()) * (1.25 if q_ >= m else 1); a = rng.uniform(0, 6.283); X_, Z_ = x + r * math.cos(a), z + r * math.sin(a)
        if okc(X_, Z_): T.append((X_, Z_, 6 if q_ >= m else k0 if rng.random() < .82 else int(rng.integers(0, 3)), rng.uniform(.4, .95) if q_ >= m else rng.uniform(.85, 1.2) * (1.12 - .42 * r / R_)))
for x, z in sow(roam, 120): T.append((x, z, int(rng.choice([0, 1, 1])), rng.uniform(1.05, 1.42)))
for x, z in sow(roam & (use != PASTURE), 150):
    for q_ in range(int(rng.integers(2, 8))):
        X_, Z_ = x + rng.normal(0, 4.5), z + rng.normal(0, 4.5)
        if okc(X_, Z_): T.append((X_, Z_, 6, rng.uniform(.35, .9)))
for x, z, k, s in trees_extra: T.append((x, z, k, s))
for x in range(-262, 268, 15):  # street trees
    for z in (-112.6, -127.4, 112.6, 127.4):
        if rng.random() < .6 and not blocked(x, [-270, -130, 0, 130, 270], 9): T.append((x + rng.uniform(-2, 2), z, pick(0, 1, 1), rng.uniform(.65, .95)))
for i, f in enumerate(FL):
    if f and f['t'] == LAWN:  # orchard grid
        s, c = rot(f['r']); f['orchard'] = 1
        for a in np.arange(-200, 200, 7.):
            for b in np.arange(-200, 200, 6.):
                x, z = f['x'] + a * c + b * s, f['z'] - a * s + b * c
                if max(abs(x), abs(z)) < 2000 and field[int((z + HALF) / 2), int((x + HALF) / 2)] == i: T.append((x, z, 5, rng.uniform(.8, 1.05)))
for n, x, z, yaw, rad_, k in SITES:  # windbreaks behind the yards
    if k in 'ABCHO':  # (the home has its own few trees)
        for a in range(-7, 8):
            for b in (0, 1):
                if rng.random() < .86: T.append((*loc(x, z, yaw, a * 6 + b * 3, -rad_ * .98 - b * 5), pick(3, 4, 4, 2), rng.uniform(.6, .9)))
RT = [b for b in builds]; keep = []; seen = {}
for x, z, k, s in T:
    if max(abs(x), abs(z)) > 2040: continue
    i, j = int((x + HALF) / 2), int((z + HALF) / 2); need = 1.2 if k in (5, 6) else 2.4
    if DR[j, i] < (1.4 if k != 6 else 1) or DB[j, i] < need * .3 or (DC[j, i] < 8.5) or RCK[j, i] < 46: continue
    bad = False
    for q_ in bt.query_ball_point((x, z), 26):  # keep trunks and most of the crown out of buildings
        b = builds[q_]; w, d = B[b['k']]; a = math.radians(b['r']); dx, dz = x - b['x'], z - b['z']; lx = dx * math.cos(a) - dz * math.sin(a); lz = dx * math.sin(a) + dz * math.cos(a)
        if abs(lx) < w / 2 + need and abs(lz) < d / 2 + need: bad = True; break
    key = (int(x / 3), int(z / 3))
    if bad or key in seen: continue
    seen[key] = 1; keep.append((x, z, k, s))
for k, pts in fences:  # clipped hedges are bushes planted close together
    if k != 'hedge': continue
    for a, b in zip(pts, pts[1:]):
        n = max(1, int(math.hypot(b[0] - a[0], b[1] - a[1]) / .95))
        for i in range(n): keep.append((a[0] + (b[0] - a[0]) * (i + .5) / n, a[1] + (b[1] - a[1]) * (i + .5) / n, 6, .40 + .05 * ((i * 7) % 5) / 5))
T = np.array(keep); T = T[np.lexsort((T[:, 0], np.floor((T[:, 1] + HALF) / 64) * 64 + np.floor((T[:, 0] + HALF) / 64)))]; pr('trees', len(T), np.bincount(T[:, 2].astype(int)))

# ---------- power lines ----------
poles = []
def line(P, off, step=44):
    P = np.asarray(P)[:, :2]; s = np.r_[0, np.cumsum(np.hypot(*np.diff(P, axis=0).T))]; run = []
    for d in np.arange(6, s[-1], step):
        x = np.interp(d, s, P[:, 0]); z = np.interp(d, s, P[:, 1]); d1 = min(d + 4, s[-1]); t = np.array([np.interp(d1, s, P[:, 0]) - np.interp(d1 - 8, s, P[:, 0]), np.interp(d1, s, P[:, 1]) - np.interp(d1 - 8, s, P[:, 1])]); t /= np.hypot(*t); run.append((round(float(x - t[1] * off), 1), round(float(z + t[0] * off), 1)))
    poles.append(run)
for R in roads:
    if R['c'] in ('hwy', 'county') and not R.get('site'): line(R['p'], -(CLS[R['c']][0] + 5.2))
    elif R.get('site') and next(s_[5] for s_ in SITES if s_[0] == R['site']) in 'ABCDHOYTSJKW': line(R['p'], CLS[R['c']][0] + 3.6, 34)
line([(-262, -113.4), (262, -113.4)], 0, 32); line([(-120, 113.6), (262, 113.6)], 0, 32); line([(5.9, -18), (5.9, -112)], 0, 30)

# ---------- light, checks, output ----------
H16 = np.round(h * 128).astype(np.int64); H16 = np.clip(H16, 0, 65535)
HF = H16 / 128
for b in builds:
    if 'y' in b: continue
    w, d = B[b['k']]; c = [loc(b['x'], b['z'], b['r'], a * w / 2, e_ * d / 2) for a in (-1, 0, 1) for e_ in (-1, 0, 1)]; y = [float(sample(HF, *p)) for p in c]; b['y'] = round(max(y) if max(y) - min(y) < .5 else float(np.mean(y)) + .2, 2); b['lo'] = round(b['y'] - min(y), 2)
pred = H16.copy(); pred[1:, 1:] = H16[1:, 1:] - (H16[1:, :-1] + H16[:-1, 1:] - H16[:-1, :-1]); pred[0, 1:] = np.diff(H16[0]); pred[1:, 0] = np.diff(H16[:, 0]); pred[0, 0] = 0; assert np.abs(pred).max() < 32000; zz = np.where(pred >= 0, pred * 2, -pred * 2 - 1).astype(np.uint16)
tr = np.empty((len(T), 8), np.uint8); xz = np.round((T[:, :2] + HALF) * 16).clip(0, 65535).astype(np.uint16); tr[:, 0] = xz[:, 0] & 255; tr[:, 1] = xz[:, 0] >> 8; tr[:, 2] = xz[:, 1] & 255; tr[:, 3] = xz[:, 1] >> 8; tr[:, 4] = T[:, 2]; tr[:, 5] = (T[:, 3] * 128).clip(1, 255); tr[:, 6] = rng.integers(0, 256, len(T)); tr[:, 7] = rng.integers(0, 256, len(T))
sec = {'H0': (zz & 255).astype(np.uint8).tobytes(), 'H1': (zz >> 8).astype(np.uint8).tobytes(), 'USE': use.tobytes(), 'FLD': field.tobytes(), 'TREE': tr.T.tobytes()}
head, blob, o = {}, b'', 0
from concurrent.futures import ThreadPoolExecutor
with ThreadPoolExecutor(4) as ex: packed = dict(zip(sec, ex.map(zpack, sec.values())))
for k, v in sec.items(): c = packed[k]; head[k] = [o, len(c), len(v)]; blob += c; o += len(c); pr(k, len(v), '->', len(c))
open(os.path.join(OUT, 'land.bin'), 'wb').write(blob)
def thin(R):
    P = R['p']; st = {'hwy': 4, 'county': 4, 'lane': 2, 'drive': 4}.get(R['c'], 1000); idx = sorted(set(list(range(0, len(P), st)) + [len(P) - 1])); return [[round(float(a), 2) for a in P[i]] for i in idx]
C = dict(sections=head, h0=int(H16[0, 0]), trees=len(T), town=TOWN, creek=[[round(float(a), 1) for a in (*creek[i], cw[i])] for i in range(0, len(creek), 5)], pond=POND, roads=[dict(c=R['c'], p=thin(R), **{k: R[k] for k in ('a', 'b', 'site') if k in R}, **({'bridge': [round(R['bridge'][0] * 2.0, 1), R['bridge'][1]]} if 'bridge' in R else {})) for R in roads],
  builds=builds, props=props, cars=cars, fences=[[k, [[round(a, 1), round(b, 1)] for a, b in p]] for k, p in fences], poles=poles, bales=bales, herds=herds, fields=FL, lots=lots, square=SQ, places=[[s[0], s[1], s[2], s[4], s[5]] for s in SITES])
json.dump(C, open(os.path.join(OUT, 'county.json'), 'w'), separators=(',', ':')); pr('json', os.path.getsize(os.path.join(OUT, 'county.json')), 'bin', len(blob), 'poles', sum(map(len, poles)), 'road km', sum(len(R['p']) for R in roads) * 2 / 1000)
pr('written')

# ---------- picture ----------
from PIL import Image, ImageDraw
PAL = np.array([(118, 128, 70), (104, 134, 62), (58, 74, 40), (142, 116, 84), (112, 82, 58), (150, 148, 66), (214, 184, 104), (196, 172, 112), (166, 166, 88), (128, 140, 76), (156, 150, 140), (130, 126, 120), (112, 122, 128), (96, 96, 98), (78, 110, 48), (172, 154, 92)], float); img = PAL[use]; gz, gx = np.gradient(mid(h), 2.0); nl = 1 / np.sqrt(1 + gx ** 2 + gz ** 2); lit = np.clip((-gx * -.55 + .72 - gz * -.42) * nl, .15, 1.3); img *= (lit * 1.05)[..., None]; im = Image.fromarray(img.clip(0, 255).astype(np.uint8)); d = ImageDraw.Draw(im); w2 = lambda x, z: ((x + HALF) / 2, (z + HALF) / 2)
d.line([w2(*p) for p in creek], fill=(70, 100, 120), width=5)
for R in roads: d.line([w2(*p[:2]) for p in R['p']], fill={'hwy': (60, 60, 62), 'main': (60, 60, 62), 'street': (70, 70, 72), 'back': (76, 76, 78), 'county': (200, 186, 160), 'lane': (170, 146, 112), 'drive': (190, 180, 160)}[R['c']], width=max(1, int(CLS[R['c']][0])))
for x, z, k, s in T: a, b = w2(x, z); rr_ = 1.6 * s; d.ellipse([a - rr_, b - rr_, a + rr_, b + rr_], fill=[(66, 92, 36), (150, 92, 36), (140, 140, 50), (40, 70, 38), (34, 58, 40), (90, 120, 50), (84, 96, 50), (120, 104, 84)][int(k)])
for k, p in fences: d.line([w2(*a) for a in p], fill=(230, 226, 214), width=1)
for b in builds:
    w, dp = B[b['k']]; d.polygon([w2(*loc(b['x'], b['z'], b['r'], a * w / 2, c * dp / 2)) for a, c in [(-1, -1), (1, -1), (1, 1), (-1, 1)]], fill=(176, 52, 40) if not b.get('home') else (224, 214, 196), outline=(20, 20, 20))
for c in cars: a, b = w2(c['x'], c['z']); d.rectangle([a - 1, b - 1, a + 1, b + 1], fill=(40, 90, 200))
im.save(os.path.join(WORK, 'map.png')); im.crop((1024 - 200, 1024 - 130, 1024 + 200, 1024 + 130)).resize((1600, 1040), Image.LANCZOS).save(os.path.join(WORK, 'town.png')); im.resize((1024, 1024), Image.LANCZOS).save(os.path.join(WORK, 'map_s.png'))
