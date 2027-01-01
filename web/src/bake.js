/* bake.js: slow, soft things worked out once on their own thread, so the moving picture costs nothing extra.
   {shingles:size} -> the shingle surface. {polys,ground} -> how much sky and how much of each lamp every spot can see. */
const rng = s => () => (s = (s * 16807) % 2147483647) / 2147483647;

function shingles(S) {
  const r = rng(91), rows = 42, H = new Float32Array(S * S), tone = new Uint8Array(S * S), shade = new Float32Array(S * S).fill(1), ch = S / rows, ft = S / 20;
  const raised = [];
  for (let i = 0; i < rows; i++) {
    const y0 = Math.round(i * ch), y1 = Math.round((i + 1) * ch), up = new Uint8Array(S), T = new Uint8Array(S);
    let x = Math.floor(r() * ft); const from = x;
    while (x < from + S) { // laminated shingles: wide raised tabs over a lower layer
      let w = Math.round((.38 + r() * .62) * ft), g = Math.round((.2 + r() * .46) * ft); if (from + S - x < w + g) { w = from + S - x; g = 0; }
      const a = 60 + r() * 195, b = 20 + r() * 150; for (let k = 0; k < w; k++) { up[(x + k) % S] = 1; T[(x + k) % S] = a; } for (let k = 0; k < g; k++) T[(x + w + k) % S] = b; x += w + g;
    }
    raised.push(up);
    for (let y = y0; y < y1; y++) { const v = (y - y0) / (y1 - y0); for (let q = 0; q < S; q++) { const j = y * S + q; H[j] = (up[q] ? 1 : .42) + (1 - v) * .75; tone[j] = T[q]; if (!up[q]) shade[j] *= .8; } }
  }
  for (let i = 0; i < rows; i++) { // each row throws a thin shadow on the one below it
    const y1 = Math.round((i + 1) * ch), over = raised[(i + 1) % rows]; for (let q = 0; q < S; q++) { const len = ch * (over[q] ? .17 : .08); for (let k = 0; k < len; k++) shade[((y1 - 1 - k + S) % S) * S + q] *= .34 + .6 * (k / len); }
  }
  const data = new Uint8Array(S * S * 4), nor = new Uint8Array(S * S * 4), k = S / 2048 * 3.2;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const j = y * S + x, g = r(), dx = (H[y * S + (x + 1) % S] - H[y * S + (x + S - 1) % S]) * k, dy = (H[((y + 1) % S) * S + x] - H[((y + S - 1) % S) * S + x]) * k, gx = (r() - .5) * .34, gy = (r() - .5) * .34, l = Math.hypot(dx - gx, dy - gy, 1);
    data[j * 4] = tone[j]; data[j * 4 + 1] = shade[j] * 255; data[j * 4 + 2] = g * 255; data[j * 4 + 3] = 255;
    nor[j * 4] = ((gx - dx) / l * .5 + .5) * 255; nor[j * 4 + 1] = ((gy - dy) / l * .5 + .5) * 255; nor[j * 4 + 2] = (1 / l * .5 + .5) * 255; nor[j * 4 + 3] = 255;
  }
  return { S, data, nor };
}

/* light: flat polygons block it. p: corners, n: facing, u/v: the surface's own axes, box: where it sits on the sheet */
function light({ polys, W, H, s, ground, lamps }) {
  const P = polys.map(o => { const m = o.n.map(Math.abs), a = m[1] >= m[0] && m[1] >= m[2] ? [0, 2] : m[0] > m[2] ? [1, 2] : [0, 1]; return { n: o.n, d: o.n[0] * o.p[0][0] + o.n[1] * o.p[0][1] + o.n[2] * o.p[0][2], a, q: o.p.map(c => [c[a[0]], c[a[1]]]), lo: [0, 1].map(i => Math.min(...o.p.map(c => c[a[i]]))), hi: [0, 1].map(i => Math.max(...o.p.map(c => c[a[i]]))) }; });
  const blocked = (x, y, z, dx, dy, dz, skip) => {
    for (let i = 0; i < P.length; i++) {
      if (i === skip) continue; const o = P[i], n = o.n, den = n[0] * dx + n[1] * dy + n[2] * dz; if (den < 1e-5 && den > -1e-5) continue;
      const t = (o.d - n[0] * x - n[1] * y - n[2] * z) / den; if (t < .04) continue; const c = [x + dx * t, y + dy * t, z + dz * t], A = c[o.a[0]], B = c[o.a[1]]; if (A < o.lo[0] || A > o.hi[0] || B < o.lo[1] || B > o.hi[1]) continue;
      let inn = false; const q = o.q; for (let k = 0, j = q.length - 1; k < q.length; j = k++) if ((q[k][1] > B) !== (q[j][1] > B) && A < (q[j][0] - q[k][0]) * (B - q[k][1]) / (q[j][1] - q[k][1]) + q[k][0]) inn = !inn; if (inn) return true;
    } return false;
  };
  const r = rng(7), N = 30, sky = Array.from({ length: N }, (_, i) => { const y = (i + .5) / N, q = Math.sqrt(1 - y * y), a = i * 2.39996; return [Math.cos(a) * q, y, Math.sin(a) * q]; });
  const lamp = lamps.map(L => { const k = Math.hypot(...L.d), d = L.d.map(v => v / k), u = [d[2], 0, -d[0]], ul = Math.hypot(...u), U = u.map(v => v / ul), V = [d[1] * U[2], d[2] * U[0] - d[0] * U[2], -d[1] * U[0]]; return Array.from({ length: 12 }, (_, i) => { const a = i * 2.39996, q = Math.sqrt((i + .5) / 12) * L.size; const e = d.map((v, j) => v + U[j] * Math.cos(a) * q + V[j] * Math.sin(a) * q), l = Math.hypot(...e); return e.map(v => v / l); }); });
  const shade = (x, y, z, n, skip, out, j) => {
    let w = 0, got = 0; for (const d of sky) { const c = d[0] * n[0] + d[1] * n[1] + d[2] * n[2]; if (c <= .02) continue; w += c; if (!blocked(x, y, z, d[0], d[1], d[2], skip)) got += c; } out[j] = w ? got / w * 255 : 0;
    lamp.forEach((L, i) => { if (L[0][0] * n[0] + L[0][1] * n[1] + L[0][2] * n[2] < -.12) { out[j + 1 + i] = 0; return; } let g = 0; for (const d of L) if (!blocked(x, y, z, d[0], d[1], d[2], skip)) g++; out[j + 1 + i] = g / L.length * 255; });
  };
  const near = (q, a, b) => { // the closest spot inside the polygon
    let inn = false, best = 1e9, X = a, Y = b; for (let k = 0, j = q.length - 1; k < q.length; j = k++) { const A = q[j], B = q[k]; if ((B[1] > b) !== (A[1] > b) && a < (A[0] - B[0]) * (b - B[1]) / (A[1] - B[1]) + B[0]) inn = !inn; const dx = B[0] - A[0], dy = B[1] - A[1], t = Math.max(0, Math.min(1, ((a - A[0]) * dx + (b - A[1]) * dy) / (dx * dx + dy * dy || 1))), ex = A[0] + dx * t, ey = A[1] + dy * t, d = Math.hypot(a - ex, b - ey); if (d < best) { best = d; X = ex; Y = ey; } } return inn ? [a, b] : [X, Y];
  };
  const out = new Uint8Array(W * H * 4).fill(255);
  polys.forEach((o, i) => { if (!o.box) return; const [bx, by, bw, bh] = o.box, q = o.p2, cx = q.reduce((a, c) => a + c[0], 0) / q.length, cy = q.reduce((a, c) => a + c[1], 0) / q.length;
    for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) { let [a, b] = near(q, (x - 1) * s + o.min[0], (y - 1) * s + o.min[1]); a += Math.sign(cx - a) * .06; b += Math.sign(cy - b) * .06; const e = .06; shade(o.o[0] + o.u[0] * a + o.v[0] * b + o.n[0] * e, o.o[1] + o.u[1] * a + o.v[1] * b + o.n[1] * e, o.o[2] + o.u[2] * a + o.v[2] * b + o.n[2] * e, o.n, i, out, ((by + y) * W + bx + x) * 4); } });
  const G = ground.n, g = new Uint8Array(G * G * 4).fill(255); for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) { const X = (x + .5) / G * ground.w - ground.w / 2, Z = (y + .5) / G * ground.w - ground.w / 2; if (Math.hypot(X, Z) > ground.w * .5) continue; shade(X, ground.y[y * G + x] + .1, Z, [0, 1, 0], -1, g, (y * G + x) * 4); }
  return { out, g };
}
onmessage = e => { const { id, job, arg } = e.data, o = job === 'shingles' ? shingles(arg) : light(arg); postMessage({ id, o }, Object.values(o).filter(v => v.buffer).map(v => v.buffer)); };
