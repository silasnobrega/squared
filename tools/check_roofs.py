"""Does the measuring still work? python tools/check_roofs.py
Designs houses whose true size is known, scans them the way a plane would, measures the scan, and compares. Needs no internet.
Also checks the drawing: every house has one front door, clear of the garage, and a garage shows where a drive runs up to the house and nowhere else."""
import os, sys
import numpy as np
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'house'))
import fit, measure
from shapely.affinity import rotate
from shapely.geometry import LineString
from shapely.ops import unary_union
B = fit.Block


def gable(x0, y0, x1, y1, ax, s, eave, hips=''):
    lo, hi = ((x0, x1), (y0, y1))[ax]; P = [(s, 0, eave - s * lo), (-s, 0, eave + s * hi)] if ax == 0 else [(0, s, eave - s * lo), (0, -s, eave + s * hi)]
    for h in hips:
        if ax == 1: P.append((s, 0, eave - s * x0) if h == '<' else (-s, 0, eave + s * x1))
        else: P.append((0, s, eave - s * y0) if h == '<' else (0, -s, eave + s * y1))
    return B(P, [x0, y0, x1, y1])


HOMES = {
    'plain gable': [gable(0, 0, 48, 28, 1, .5, 10)],
    'hip': [gable(0, 0, 56, 32, 1, .42, 10, '<>')],
    'L with a valley': [gable(0, 0, 52, 30, 1, .6, 12), gable(30, -14, 50, 15, 0, .6, 12)],
    'two gables of different pitch': [gable(0, 12, 34, 32, 1, 1., 24), gable(6, 0, 28, 22, 0, .7, 24)],
    'house and lower garage': [gable(0, 0, 44, 28, 1, .58, 19), gable(44, 2, 66, 26, 1, .42, 10)],
    'garage mapped as its own building': [gable(0, 0, 44, 30, 1, .58, 19), gable(44, 2, 66, 26, 1, .42, 10)],
    'wing across the front door': [gable(0, 0, 40, 28, 1, .5, 10), gable(12, -12, 30, 15, 0, .5, 10)],
    'very low front': [gable(0, 0, 40, 28, 1, .4, 7.6)],
    'saltbox': [B([(0, .75, 18.), (0, -.5, 18 + .75 * 12 + .5 * 12)], [0, 0, 40, 36])],
}
DRIVE = {'house and lower garage': (47, 63), 'garage mapped as its own building': (47, 63), 'plain gable': (4, 16)}  # where a drive meets the house
bad = 0
for n, (name, blocks) in enumerate(HOMES.items()):
    R = np.random.default_rng(n); U = unary_union([b.poly() for b in blocks]); m = 26000; x, y = R.uniform(-70, 120, m), R.uniform(-80, 110, m); t = np.radians(17)
    ring = [(0, 0)] + [(q * np.cos(a), q * np.sin(a)) for q in (.4, .75) for a in np.linspace(0, 2 * np.pi, 9)[:-1]]  # the laser's spot is about a foot and a half wide
    H = np.array([fit.top(blocks, x + u, y + v)[0] for u, v in ring]); hit = H > 0; part = hit.mean(0); roof, yard = part > .15, part < .85; split = roof & yard  # a pulse split by the edge comes back twice
    near = np.where(hit, H, np.nan); z = np.where(roof, np.nan_to_num(np.nansum(near, 0) / np.maximum(1, hit.sum(0))), .02 * y)
    W = U.buffer(-1.5, join_style=2).exterior; wx, wy = np.array([W.interpolate(d).coords[0] for d in R.uniform(0, W.length, int(W.length * .5))]).T; wz = R.uniform(1, np.maximum(3, fit.top(blocks, wx, wy)[0] - 1.5))  # it also hits the walls under the eaves
    A = np.vstack([np.c_[x, y, z, np.where(roof, 1, 2), np.ones(m), 1 + split], np.c_[x, y, .02 * y, np.full(m, 2), np.full(m, 2), np.full(m, 2)][split], np.c_[wx, wy, wz, np.ones((len(wx), 3))]]); A[:, 2] += R.normal(0, .07, len(A))
    dr = DRIVE.get(name); gx, gy = A[:, 0], A[:, 1]; dark = (abs(gy + 45) < 14) | ((dr[0] < gx) & (gx < dr[1]) & (gy < 6) & (gy > -45) if dr else False); A = np.c_[A, np.where(dark, 60, 190) + R.normal(0, 12, len(A))]  # asphalt sends back less light than grass
    A[:, 0] -= 25; A[:, 1] -= 15; A[:, :2] = np.c_[A[:, 0] * np.cos(t) - A[:, 1] * np.sin(t), A[:, 0] * np.sin(t) + A[:, 1] * np.cos(t)]
    kx = (111412.84 * np.cos(np.radians(40)) - 93.5 * np.cos(np.radians(120))) * fit.FT; ky = (111132.95 - 559.82 * np.cos(np.radians(80))) * fit.FT
    from shapely.affinity import translate, affine_transform
    ll = lambda g: affine_transform(rotate(translate(g, -25, -15), 17, origin=(0, 0)), [1 / kx, 0, 0, 1 / ky, -100, 40])
    r = measure.shape('1 Test St, Nowhere, KS 00000', (-100, 40), [dict(geometry=ll(g.buffer(-1, join_style=2))) for g in ([b.poly() for b in blocks] if 'mapped' in name else [U])], [dict(cls='residential', name='test st', line=ll(LineString([(-150, -45), (200, -45)])))], 'Made_Up_2024', A)
    q = np.random.default_rng(9); px, py = q.uniform(*U.bounds[::2], 40000), q.uniform(*U.bounds[1::2], 40000); k = fit.top(blocks, px, py)[0] > 0; h = .05
    slope = np.hypot((fit.top(blocks, px + h, py)[0] - fit.top(blocks, px, py)[0]) / h, (fit.top(blocks, px, py + h)[0] - fit.top(blocks, px, py)[0]) / h); true = np.sqrt(1 + np.where(slope < 2, slope, 0)[k] ** 2).mean() * U.area / 100
    ok = r['how'] == 'measured' and abs(r['sq'] / true - 1) < .04 and r['test']['leaks'] < .003; bad += not ok
    o = r['spec']['real']['open']; door, cars = [[q for q in o if q.get('kind') == k] for k in ('door', 'garage')]; gap = min((abs(q['at'][0] - door[0]['at'][0]) for q in cars), default=99) if door else 0
    look = len(door) == 1 and door[0]['n'][1] < -.9 and gap > 6 and bool(cars) == bool(dr) and all(dr[0] - 3 < q['at'][0] - r0 < dr[1] + 3 for q in cars for r0 in [min(0, *[b.r[0] for b in blocks])])
    if not look: bad += 1; print('FAIL', name, 'doors', door, 'garage', cars)
    print('ok  ' if ok else 'FAIL', name, f"{r['sq']} squares, really {true:.1f}", r['test'])
sys.exit(bad)
