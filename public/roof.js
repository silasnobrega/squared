/* roof.js: a roof is real 3D geometry in feet. Every square and linear foot in the product is measured from it. */
(function (root) {
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

  /* spec: {kind:'gable'|'hip', L, W, p, stories, wing:{cx,w,d}, garage:{g,w}, pipes, vents} */
  /* a real house: its slopes, edges and walls arrive measured instead of worked out from length, width and pitch */
  function real(spec) {
    const q = spec.real, facets = q.facets.map(f => ({ ...f, area: f.area ?? area(f.pts) })), edges = q.edges.map(e => ({ ...e, len: dist(e.a, e.b) }));
    facets.forEach(f => { f.n = normal(f.pts); if (f.n[2] < 0) f.n = f.n.map(x => -x); });
    return { spec, facets, edges, walls: [], pipes: [], vents: [], dish: null, chimney: null, wall: q.wall, box: [spec.L, spec.W, q.rise, 0] };
  }
  function build(spec) {
    if (spec.real) return real(spec);
    const { kind, L, W, p, stories = 1, wing, garage } = spec;
    const s = p / 12, h = (W / 2) * s, wall = stories * 9;
    const facets = [], edges = [], walls = [];
    const F = (id, name, pts, group) => facets.push({ id, name, pts, group, pitch: p });
    const E = (type, a, b, ids) => edges.push({ type, a, b, facets: ids, len: dist(a, b) });
    const Wl = (pts, group) => walls.push({ pts, group });
    const hip = kind === 'hip', i = hip ? W / 2 : 0;
    const A = [0, 0, 0], B = [L, 0, 0], C = [L, W, 0], D = [0, W, 0], R1 = [i, W / 2, h], R2 = [L - i, W / 2, h];
    let front = [A, B, R2, R1];
    if (wing) {
      const { cx, w, d } = wing, zr = (w / 2) * s;
      const l = [cx - w / 2, 0, 0], r = [cx + w / 2, 0, 0], t = [cx, w / 2, zr];
      const l2 = [cx - w / 2, -d, 0], r2 = [cx + w / 2, -d, 0], t2 = [cx, -d, zr];
      front = [A, l, t, r, B, R2, R1];
      F('wl', 'Front wing, left side', [l2, l, t, t2], 'wing'); F('wr', 'Front wing, right side', [r, r2, t2, t], 'wing');
      E('eave', l2, l, ['wl']); E('eave', r, r2, ['wr']); E('rake', l2, t2, ['wl']); E('rake', r2, t2, ['wr']);
      E('ridge', t2, t, ['wl', 'wr']); E('valley', l, t, ['wl', 'f']); E('valley', r, t, ['wr', 'f']);
      E('eave', A, l, ['f']); E('eave', r, B, ['f']);
      const dn = q => [q[0], q[1], -wall];
      Wl([l2, t2, r2, dn(r2), dn(l2)], 'wing'); Wl([l2, l, dn(l), dn(l2)], 'wing'); Wl([r, r2, dn(r2), dn(r)], 'wing');
    } else E('eave', A, B, ['f']);
    F('f', 'Front slope', front, 'main'); F('b', 'Back slope', [C, D, R1, R2], 'main');
    E('eave', C, D, ['b']); E('ridge', R1, R2, ['f', 'b']);
    const dn = q => [q[0], q[1], -wall];
    if (hip) {
      F('l', 'Left slope', [D, A, R1], 'main'); F('r', 'Right slope', [B, C, R2], 'main');
      E('eave', D, A, ['l']); E('eave', B, C, ['r']);
      E('hip', A, R1, ['f', 'l']); E('hip', D, R1, ['b', 'l']); E('hip', B, R2, ['f', 'r']); E('hip', C, R2, ['b', 'r']);
      Wl([D, A, dn(A), dn(D)], 'main'); Wl([B, C, dn(C), dn(B)], 'main');
    } else {
      E('rake', A, R1, ['f']); E('rake', D, R1, ['b']); E('rake', B, R2, ['f']); E('rake', C, R2, ['b']);
      Wl([D, R1, A, dn(A), dn(D)], 'main'); Wl([B, R2, C, dn(C), dn(B)], 'main');
    }
    Wl([A, B, dn(B), dn(A)], 'main'); Wl([C, D, dn(D), dn(C)], 'main');
    if (garage) {
      const { g, w } = garage, z = -(wall - 9), y0 = (W - w) / 2, y1 = y0 + w, hz = z + (w / 2) * s, m = W / 2;
      const a = [L, y0, z], b = [L + g, y0, z], c = [L + g, y1, z], d = [L, y1, z], r1 = [L, m, hz], r2 = [L + g, m, hz];
      F('gf', 'Garage front', [a, b, r2, r1], 'garage'); F('gb', 'Garage back', [c, d, r1, r2], 'garage');
      E('eave', a, b, ['gf']); E('eave', c, d, ['gb']); E('rake', b, r2, ['gf']); E('rake', c, r2, ['gb']); E('ridge', r1, r2, ['gf', 'gb']);
      E('step', a, r1, ['gf']); E('step', d, r1, ['gb']);
      Wl([b, r2, c, dn(c), dn(b)], 'garage'); Wl([a, b, dn(b), dn(a)], 'garage'); Wl([c, d, dn(d), dn(c)], 'garage');
    }
    facets.forEach(f => { f.area = area(f.pts); f.n = normal(f.pts); if (f.n[2] < 0) f.n = f.n.map(x => -x); });
    const mid = { main: [L / 2, W / 2], wing: wing ? [wing.cx, 0] : 0, garage: garage ? [L + garage.g / 2, W / 2] : 0 };
    walls.forEach(w => { // walls face away from the middle of their own block
      w.n = normal(w.pts); const q = w.pts[0], o = mid[w.group];
      if (w.n[0] * (q[0] - o[0]) + w.n[1] * (q[1] - o[1]) < 0) w.n = w.n.map(x => -x);
    });
    const at = (f, u, v) => { // a point on a facet; u along the eave, v up the slope
      const q = facets.find(x => x.id === f).pts, xs = q.map(k => k[0]), ys = q.map(k => k[1]);
      const x = Math.min(...xs) + u * (Math.max(...xs) - Math.min(...xs));
      const yy = f === 'b' ? W - v * W / 2 : v * W / 2;
      return [x, yy, Math.min(yy, W - yy) * s];
    };
    const spots = [[.68, .62], [.56, .72], [.44, .62], [.34, .74], [.74, .8]];
    const pipes = Array.from({ length: spec.pipes || 0 }, (_, k) => ({ facet: 'b', at: at('b', ...spots[k % 5]) }));
    const vs = [[.36, .86], [.5, .88], [.64, .86], [.44, .87], [.57, .87], [.3, .86]];
    const vents = Array.from({ length: spec.vents || 0 }, (_, k) => ({ facet: 'b', at: at('b', ...vs[k % 6]) }));
    const dish = spec.dish ? { facet: 'b', at: at('b', .26, .3) } : null;
    const chimney = spec.chimney && !hip ? { facet: 'b', at: at('b', .2, .55) } : null;
    return { spec, facets, edges, walls, pipes, vents, dish, chimney, wall, box: [L + (garage ? garage.g : 0), W, h, wing ? wing.d : 0] };
  }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function areaVec(pts) {
    let v = [0, 0, 0];
    for (let i = 0; i < pts.length; i++) { const c = cross(pts[i], pts[(i + 1) % pts.length]); v = [v[0] + c[0], v[1] + c[1], v[2] + c[2]]; }
    return v;
  }
  function area(pts) { return Math.hypot(...areaVec(pts)) / 2; }
  function normal(pts) { const v = areaVec(pts), l = Math.hypot(...v) || 1; return v.map(x => x / l); }

  /* Measure any set of slopes. An edge counts if a slope it belongs to is in the set. */
  function measure(g, ids) {
    const S = new Set(ids || g.facets.map(f => f.id)), m = { eave: 0, rake: 0, ridge: 0, hip: 0, valley: 0, step: 0 };
    let a = 0;
    g.facets.forEach(f => { if (S.has(f.id)) a += f.area; });
    g.edges.forEach(e => { if (e.facets.some(x => S.has(x))) m[e.type] += e.len; });
    for (const k in m) m[k] = Math.round(m[k]);
    m.sq = Math.round(a) / 100;
    m.pipes = g.pipes.filter(p => S.has(p.facet)).length; m.vents = g.vents.filter(p => S.has(p.facet)).length;
    m.pitch = g.spec.p; m.stories = g.spec.stories || 1; m.layers = g.spec.layers || 1; m.dish = g.dish && S.has('b') ? 1 : 0; m.chimney = g.chimney && S.has('b') ? 1 : 0; m.rvent = g.spec.rvent && S.has('b') ? Math.round(g.edges.find(e => e.type === 'ridge' && e.facets.includes('b')).len) : 0;
    return m;
  }

  root.Roof = { build, measure, normal };
  if (typeof module !== 'undefined') module.exports = root.Roof;
})(typeof window !== 'undefined' ? window : globalThis);
