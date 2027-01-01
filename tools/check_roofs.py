"""Does the measuring still work? python tools/check_roofs.py
Designs houses whose true size is known, scans them the way a plane would, measures the scan, and compares. Needs no internet."""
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
    'saltbox': [B([(0, .75, 18.), (0, -.5, 18 + .75 * 12 + .5 * 12)], [0, 0, 40, 36])],
}
bad = 0
for n, (name, blocks) in enumerate(HOMES.items()):
    R = np.random.default_rng(n); U = unary_union([b.poly() for b in blocks]); m = 26000; x, y = R.uniform(-70, 120, m), R.uniform(-80, 110, m)
    top = fit.top(blocks, x, y)[0]; on = top > 0; z = np.where(on, top, .02 * y) + R.normal(0, .07, m); t = np.radians(17)
    W = U.buffer(-1.5, join_style=2).exterior; wall = [W.interpolate(d).coords[0] for d in R.uniform(0, W.length, int(W.length * .5))]; wx, wy = np.array(wall).T  # the laser also hits the walls under the eaves
    wz = R.uniform(1, np.maximum(3, fit.top(blocks, wx, wy)[0] - 1.5)); x, y, z, on = np.r_[x, wx], np.r_[y, wy], np.r_[z, wz], np.r_[on, np.ones(len(wx), bool)]; m = len(x)
    A = np.c_[x, y, z, np.where(on, 1, 2), np.ones(m), np.ones(m)]; A[:, 0] -= 25; A[:, 1] -= 15; A[:, :2] = np.c_[A[:, 0] * np.cos(t) - A[:, 1] * np.sin(t), A[:, 0] * np.sin(t) + A[:, 1] * np.cos(t)]
    kx = (111412.84 * np.cos(np.radians(40)) - 93.5 * np.cos(np.radians(120))) * fit.FT; ky = (111132.95 - 559.82 * np.cos(np.radians(80))) * fit.FT
    from shapely.affinity import translate, affine_transform
    ll = lambda g: affine_transform(rotate(translate(g, -25, -15), 17, origin=(0, 0)), [1 / kx, 0, 0, 1 / ky, -100, 40])
    r = measure.shape('1 Test St, Nowhere, KS 00000', (-100, 40), [dict(geometry=ll(U.buffer(-1, join_style=2)))], [dict(cls='residential', name='test st', line=ll(LineString([(-150, -45), (200, -45)])))], 'Made_Up_2024', A)
    q = np.random.default_rng(9); px, py = q.uniform(*U.bounds[::2], 40000), q.uniform(*U.bounds[1::2], 40000); k = fit.top(blocks, px, py)[0] > 0; h = .05
    slope = np.hypot((fit.top(blocks, px + h, py)[0] - fit.top(blocks, px, py)[0]) / h, (fit.top(blocks, px, py + h)[0] - fit.top(blocks, px, py)[0]) / h); true = np.sqrt(1 + np.where(slope < 2, slope, 0)[k] ** 2).mean() * U.area / 100
    ok = r['how'] == 'measured' and abs(r['sq'] / true - 1) < .04 and r['test']['leaks'] < .003; bad += not ok
    print('ok  ' if ok else 'FAIL', name, f"{r['sq']} squares, really {true:.1f}", r['test'])
sys.exit(bad)
