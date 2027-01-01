"""Makes public/sample.json, the house on the first screen. It is not a real home: it designs one, scans it the way a plane would, and measures that scan with the same code as everyone else's."""
import json, os, sys
import numpy as np
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
sys.path.insert(0, os.path.join(ROOT, 'house'))
import fit, emit
from shapely.geometry import LineString
from shapely.ops import unary_union
R = np.random.default_rng(11)
B = fit.Block
s, t = .62, .75
blocks = [
    B([(0, s, 19.), (0, -s, 19 + s * 32)], [0, 0, 54, 32]),
    B([(t, 0, 19 - t * 31), (-t, 0, 19 + t * 51)], [31, -9, 51, 18]),
    B([(0, s, 10 + s * 0), (0, -s, 10 + s * 26)], [54, 0, 80, 26]),
    B([(t, 0, 10 - t * 6), (-t, 0, 10 + t * 24)], [6, -7, 24, 14]),
]
n = 52000; x, y = R.uniform(-75, 155, n), R.uniform(-95, 125, n)
land = lambda x, y: .035 * (y - 10) + 1.6 * np.sin(x / 47 + 1) * np.cos(y / 39)
z, top = land(x, y), fit.top(blocks, x, y)[0]; on = top > 0
z = np.where(on, top + .9, z) + R.normal(0, .05, n); c = np.where(on, 6, 2); P = [np.c_[x, y, z, c]]
for X, Y, H, W in [(-26, 48, 46, 15), (12, 66, 58, 18), (58, 72, 52, 17), (104, 50, 44, 15), (-44, 6, 34, 11), (122, 4, 38, 12), (86, 84, 60, 18), (-20, 92, 55, 17)]:
    m = 5200; u = R.normal(size=(m, 3)); u /= np.linalg.norm(u, axis=1)[:, None]; r = R.uniform(.55, 1, m)[:, None] ** .5 * (1 + .16 * np.sin(u[:, :1] * 7 + X) * np.cos(u[:, 1:2] * 6))
    q = u * r * [W, W, H * .36] + [X, Y, H * .64]; q[:, 2] += land(X, Y); P.append(np.c_[q, np.full(m, 5)])
A = np.vstack(P); A = np.c_[A, np.ones(len(A)), np.ones(len(A))]; A[:, 0] -= 35; A[:, 1] -= 15
from shapely.affinity import translate
poly = translate(unary_union([b.poly() for b in blocks]), -35, -15)
F = fit.fit(A, poly); print('fit', F['ok'], F['cover'], len(F['blocks']))
spec = emit.build(F, poly, LineString([(-200, -75), (200, -75)]), dict(rough=False, A=A))
json.dump(dict(points=spec.pop('scan'), spec=spec), open(os.path.join(ROOT, 'public', 'sample.json'), 'w'), separators=(',', ':'))
