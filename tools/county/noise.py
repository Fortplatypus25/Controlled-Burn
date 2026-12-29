"""Fast gradient noise and small numeric helpers shared by the county tools."""
import numpy as np, numba as nb

@nb.njit(cache=True, fastmath=True)
def _h(ix, iz, s):
    n = (ix * 374761393 + iz * 668265263 + s * 1274126177) & 0xffffffff
    n = ((n ^ (n >> 13)) * 1274126177) & 0xffffffff
    return n ^ (n >> 16)

@nb.njit(cache=True, fastmath=True)
def _g(ix, iz, s, dx, dz):
    a = (_h(ix, iz, s) & 0xffff) * (6.283185307 / 65536.0)
    return np.cos(a) * dx + np.sin(a) * dz

@nb.njit(cache=True, fastmath=True)
def n2(x, z, s):
    fx = np.floor(x); fz = np.floor(z); ix = int(fx); iz = int(fz); dx = x - fx; dz = z - fz
    u = dx * dx * dx * (dx * (dx * 6 - 15) + 10); v = dz * dz * dz * (dz * (dz * 6 - 15) + 10)
    a = _g(ix, iz, s, dx, dz); b = _g(ix + 1, iz, s, dx - 1, dz); c = _g(ix, iz + 1, s, dx, dz - 1); d = _g(ix + 1, iz + 1, s, dx - 1, dz - 1)
    return 1.55 * ((a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v)

@nb.njit(cache=True, parallel=True, fastmath=True)
def fbm(X, Z, wave, octaves, seed, ridged=False, gain=.5):
    out = np.empty(X.shape, np.float32); H, W = X.shape
    for j in nb.prange(H):
        for i in range(W):
            f = 1.0 / wave; a = 1.0; t = 0.0; q = 0.0
            for o in range(octaves):
                v = n2(X[j, i] * f + o * 17.3, Z[j, i] * f - o * 9.1, seed + o)
                t += a * ((1 - 2 * abs(v)) if ridged else v); q += a; a *= gain; f *= 2.03
            out[j, i] = t / q
    return out

@nb.njit(cache=True, fastmath=True)
def erode(h, drops, seed, mask, radius=2, life=42):
    """droplet erosion on a square grid"""
    np.random.seed(seed); n = h.shape[0]
    for _ in range(drops):
        x = np.random.random() * (n - 4) + 1; z = np.random.random() * (n - 4) + 1
        if mask[int(z), int(x)] < np.random.random(): continue
        dx = dz = 0.0; sp = 1.0; w = 1.0; sed = 0.0
        for _k in range(life):
            i = int(x); j = int(z); u = x - i; v = z - j
            a = h[j, i]; b = h[j, i + 1]; c = h[j + 1, i]; d = h[j + 1, i + 1]
            gx = (b - a) * (1 - v) + (d - c) * v; gz = (c - a) * (1 - u) + (d - b) * u; h0 = a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v
            dx = dx * .1 - gx * .9; dz = dz * .1 - gz * .9; l = (dx * dx + dz * dz) ** .5
            if l < 1e-6: break
            dx /= l; dz /= l; x += dx; z += dz
            if x < 1 or z < 1 or x > n - 3 or z > n - 3: break
            i2 = int(x); j2 = int(z); u2 = x - i2; v2 = z - j2
            h1 = h[j2, i2] * (1 - u2) * (1 - v2) + h[j2, i2 + 1] * u2 * (1 - v2) + h[j2 + 1, i2] * (1 - u2) * v2 + h[j2 + 1, i2 + 1] * u2 * v2
            dh = h1 - h0; cap = max(-dh, .02) * sp * w * 5.0
            if sed > cap or dh > 0:
                m = min(dh, sed) if dh > 0 else (sed - cap) * .3
                sed -= m; h[j, i] += m * (1 - u) * (1 - v); h[j, i + 1] += m * u * (1 - v); h[j + 1, i] += m * (1 - u) * v; h[j + 1, i + 1] += m * u * v
            else:
                m = min((cap - sed) * .28, -dh); tot = 0.0
                for q in range(-radius, radius + 1):
                    for p in range(-radius, radius + 1): tot += max(0.0, radius + .5 - (p * p + q * q) ** .5)
                for q in range(-radius, radius + 1):
                    for p in range(-radius, radius + 1):
                        k = max(0.0, radius + .5 - (p * p + q * q) ** .5) / tot; jj = min(max(j + q, 0), n - 1); ii = min(max(i + p, 0), n - 1); h[jj, ii] -= m * k
                sed += m
            sp = max(0.2, sp * sp - dh * 4.0) ** .5; w *= .985
    return h

@nb.njit(cache=True, parallel=True, fastmath=True)
def sunbake(h, cell, sx, sy, sz, reach):
    """how much of the sun each point sees over the hills, with a soft edge"""
    n = h.shape[0]; out = np.empty((n, n), np.float32); l = (sx * sx + sz * sz) ** .5; ux = sx / l; uz = sz / l; tan = sy / l
    for j in nb.prange(n):
        for i in range(n):
            h0 = h[j, i] + .3; t = cell * 1.5; m = 1.0
            while t < reach:
                x = i + ux * t / cell; z = j + uz * t / cell
                if x < 0 or z < 0 or x >= n - 1 or z >= n - 1: break
                a = int(x); b = int(z); u = x - a; v = z - b
                q = (h[b, a] * (1 - u) + h[b, a + 1] * u) * (1 - v) + (h[b + 1, a] * (1 - u) + h[b + 1, a + 1] * u) * v
                m = min(m, .5 + (h0 + t * tan - q) / (t * .035))
                if m <= 0: m = 0.0; break
                t += cell * (1.0 + t * .004)
            out[j, i] = m
    return out

@nb.njit(cache=True, fastmath=True)
def scatter(prob, rad, cell, seed, tries, half):
    """variable-radius dart throwing. prob, rad: grids (cell metres); returns x,z"""
    np.random.seed(seed); n = prob.shape[0]; g = 3.0; m = int(2 * half / g) + 1; head = -np.ones((m, m), np.int32); nxt = []; xs = []; zs = []; rs = []
    for _ in range(tries):
        x = np.random.random() * 2 * half; z = np.random.random() * 2 * half; i = int(x / cell); j = int(z / cell)
        if prob[j, i] <= 0 or np.random.random() > prob[j, i]: continue
        r = rad[j, i]; a = int(x / g); b = int(z / g); k = int(r / g) + 1; ok = True
        for q in range(max(0, b - k), min(m, b + k + 1)):
            for p in range(max(0, a - k), min(m, a + k + 1)):
                c = head[q, p]
                while c >= 0:
                    R = min(r, rs[c])
                    if (xs[c] - x) ** 2 + (zs[c] - z) ** 2 < R * R: ok = False; break
                    c = nxt[c]
                if not ok: break
            if not ok: break
        if ok: xs.append(x); zs.append(z); rs.append(r); nxt.append(head[b, a]); head[b, a] = len(xs) - 1
    return np.array(xs), np.array(zs)

def smooth(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def spline(P, step=2.0):
    """centripetal Catmull-Rom through P, evenly resampled"""
    P = np.asarray(P, float)
    if len(P) == 2: n = max(2, int(np.hypot(*(P[1] - P[0])) / step) + 1); return np.linspace(P[0], P[1], n)
    Q = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]]); out = []
    for i in range(1, len(Q) - 2):
        p0, p1, p2, p3 = Q[i - 1:i + 3]; t0 = 0; t1 = t0 + np.linalg.norm(p1 - p0) ** .5; t2 = t1 + np.linalg.norm(p2 - p1) ** .5; t3 = t2 + np.linalg.norm(p3 - p2) ** .5
        t = np.linspace(t1, t2, 60, endpoint=False)[:, None]; A1 = (t1 - t) / (t1 - t0) * p0 + (t - t0) / (t1 - t0) * p1; A2 = (t2 - t) / (t2 - t1) * p1 + (t - t1) / (t2 - t1) * p2; A3 = (t3 - t) / (t3 - t2) * p2 + (t - t2) / (t3 - t2) * p3
        B1 = (t2 - t) / (t2 - t0) * A1 + (t - t0) / (t2 - t0) * A2; B2 = (t3 - t) / (t3 - t1) * A2 + (t - t1) / (t3 - t1) * A3; out.append((t2 - t) / (t2 - t1) * B1 + (t - t1) / (t2 - t1) * B2)
    out = np.vstack(out + [P[-1:]]); s = np.r_[0, np.cumsum(np.hypot(*np.diff(out, axis=0).T))]; n = max(2, int(round(s[-1] / step)) + 1); q = np.linspace(0, s[-1], n)
    return np.c_[np.interp(q, s, out[:, 0]), np.interp(q, s, out[:, 1])]
