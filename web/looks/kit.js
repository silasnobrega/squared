/* kit.js: what the three design directions share. The address, the measured house, its price, and the house as plain geometry. No looks in here. */
import { Vector3, Vector2, BufferGeometry, Float32BufferAttribute, ShapeUtils } from 'three';
export const $ = s => document.querySelector(s), clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), ease = k => k * k * (3 - 2 * k), mix = (a, b, k) => a + (b - a) * k, num = n => Math.round(n).toLocaleString('en-US'), usd = n => '$' + num(Math.round(n / 100) * 100);
export const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, small = Math.min(innerWidth, innerHeight) < 600;
const UP = new Vector3(0, 1, 0);

const ask = async q => { const r = await fetch('../api/quote?' + new URLSearchParams({ ...q, v: 6 })), d = await r.json(); if (d.err) throw Error(d.err); return d; };
export async function load(addr) { // the real answer for the real address
  const { at } = await ask({ find: addr }), [h, st] = await Promise.all([ask({ house: addr, at: at.join() }), Places.state(addr, at).catch(() => '')]);
  const g = Roof.build(h.spec), m = Quote.measure(g), sure = h.how === 'measured', price = s => Quote.price(m, COMPANY.shingles[s], h.how, st, h.range);
  return { addr, line: addr.split(',')[0].replace(/\d+(ST|ND|RD|TH)\b|\b[A-Z]{4,}\b/g, w => w[0] + w.slice(1).toLowerCase()), h, g, m, sure, price, p: price(0), year: h.year, house: solid(h.spec, g), cloud: unpack(h.points, h.spec) };
}

/* ---------- the house in feet, middle of the lot at 0,0, y is up ---------- */
const mapper = q => (x, y, z) => new Vector3(x - q.view[0], z, q.view[1] - y);
function lifter(q) { const g = q.ground; return (X, Z) => { const x = X + q.view[0], y = q.view[1] - Z, u = clamp((x - g.x0) / g.step, 0, g.nx - 1.001), v = clamp((y - g.y0) / g.step, 0, g.ny - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, z = (m, n) => g.z[n * g.nx + m]; return (z(i, j) * (1 - a) + z(i + 1, j) * a) * (1 - b) + (z(i, j + 1) * (1 - a) + z(i + 1, j + 1) * a) * b; }; }
function poly(pts, n) { const u = Math.abs(n.y) > .999 ? new Vector3(1, 0, 0) : new Vector3().crossVectors(UP, n).normalize(), v = new Vector3().crossVectors(n, u), p2 = pts.map(p => new Vector2(p.dot(u), p.dot(v))), ccw = ShapeUtils.area(p2) > 0, L = pts.map((_, i) => ccw ? i : pts.length - 1 - i); return { pts, n, u, v, p2, mid: pts.reduce((s, p) => s.add(p), new Vector3()).divideScalar(pts.length), tris: ShapeUtils.triangulateShape(L.map(i => p2[i]), []).map(t => t.map(i => L[i])) }; }
function solid(spec, g) {
  const q = spec.real, w3 = mapper(q), lift = lifter(q);
  const roofs = q.facets.map((f, i) => { const pts = f.pts.map(p => w3(p[0], p[1], p[2] + q.wall)), n = new Vector3(); pts.forEach((p, i) => n.add(new Vector3().crossVectors(p, pts[(i + 1) % pts.length]))); n.normalize(); if (n.y < 0) n.negate(); return { ...poly(pts, n), area: g.facets[i].area, pitch: f.pitch }; });
  const walls = q.walls.map(w => poly(w.pts.map(p => w3(...p)), new Vector3(w.n[0], w.n[2], -w.n[1]).normalize()));
  const edges = q.edges.map(e => ({ type: e.type, a: w3(e.a[0], e.a[1], e.a[2] + q.wall), b: w3(e.b[0], e.b[1], e.b[2] + q.wall) })), all = roofs.flatMap(r => r.pts), X = all.map(p => p.x), Z = all.map(p => p.z);
  return { roofs, walls, edges, lift, size: q.view[2], top: Math.max(...all.map(p => p.y)), eave: q.wall, half: [Math.max(...X.map(Math.abs)), Math.max(...Z.map(Math.abs))] };
}
export function mesh(polys, { thick = 0, id } = {}) { // polygons to triangles. aId says which slope, aMid is its middle, so a look can move each slope by itself
  const P = [], N = [], U = [], I = [], M = []; const put = (c, n, r, i, u) => { P.push(c.x, c.y, c.z); N.push(n.x, n.y, n.z); U.push(u.x, u.y); I.push(id ?? i); M.push(r.mid.x, r.mid.y, r.mid.z); };
  polys.forEach((r, i) => { r.tris.forEach(t => t.forEach(k => put(r.pts[k], r.n, r, i, r.p2[k]))); if (!thick) return; const low = c => c.clone().addScaledVector(UP, -thick), dn = UP.clone().negate(); r.tris.forEach(t => [t[0], t[2], t[1]].forEach(k => put(low(r.pts[k]), dn, r, i, r.p2[k])));
    r.pts.forEach((a, k) => { const b = r.pts[(k + 1) % r.pts.length], n = new Vector3(a.z - b.z, 0, b.x - a.x).normalize(); if (n.dot(a.clone().sub(r.mid)) < 0) n.negate(); const z = new Vector2(); [[a, b, low(b)], [a, low(b), low(a)]].forEach(t => { const f = new Vector3().crossVectors(t[1].clone().sub(t[0]), t[2].clone().sub(t[0])); (f.dot(n) < 0 ? [t[0], t[2], t[1]] : t).forEach(c => put(c, n, r, i, z)); }); }); });
  const G = new BufferGeometry(); [['position', P, 3], ['normal', N, 3], ['uv', U, 2], ['aId', I, 1], ['aMid', M, 3]].forEach(([k, a, n]) => G.setAttribute(k, new Float32BufferAttribute(a, n))); return G;
}
export function scatter(polys, n, rnd = Math.random) { // n grains spread evenly over some polygons
  const T = polys.flatMap((r, i) => r.tris.map(t => { const [a, b, c] = t.map(k => r.pts[k]), x = b.clone().sub(a), y = c.clone().sub(a); return { a, x, y, r, i, s: new Vector3().crossVectors(x, y).length() }; })), all = T.reduce((s, t) => s + t.s, 0), out = []; let acc = 0, k = 0;
  T.forEach(t => { acc += t.s / all * n; for (; k < acc && k < n; k++) { let u = rnd(), v = rnd(); if (u + v > 1) { u = 1 - u; v = 1 - v; } out.push({ p: t.a.clone().addScaledVector(t.x, u).addScaledVector(t.y, v), n: t.r.n, r: t.r, i: t.i }); } }); return out;
}
function unpack(p, spec) { // the laser points themselves: kind 0 is this house, 1 is trees and everything else standing, 2 is the ground
  if (!p?.xyz) return []; const s = atob(p.xyz), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); const D = new Int16Array(b.buffer), w3 = mapper(spec.real), out = []; for (let i = 0; i < D.length / 3; i++) out.push({ p: w3(D[i * 3] / 10, D[i * 3 + 1] / 10, D[i * 3 + 2] / 10), k: i < p.n[0] ? 0 : i < p.n[0] + p.n[1] ? 1 : 2 }); return out;
}

/* ---------- the page around it ---------- */
export const LIVE = a => 'https://squared-three.vercel.app/#' + encodeURIComponent(a), address = () => { try { return decodeURIComponent(location.hash.slice(1)); } catch { return ''; } };
export function start(run) { // needs an address after the #, or asks for one
  addEventListener('hashchange', () => location.reload()); const f = $('#ask'); f.onsubmit = e => { e.preventDefault(); const v = f.a.value.trim(); if (v) location.hash = encodeURIComponent(v); };
  const a = address(); if (!a) { document.body.dataset.v = 'ask'; return f.a.focus(); } document.body.dataset.v = 'load'; $('#wait').textContent = 'Finding ' + a.split(',')[0];
  document.querySelectorAll('.book').forEach(b => b.href = LIVE(a)); return Promise.all([load(a), document.fonts.load('500 40px Geist')]).then(([d]) => { if (!d.sure) throw Error("We can't confirm the shape of this roof yet, so this design can't show it. Try another address."); return run(d); }).then(() => { document.body.dataset.v = 'on'; }).catch(e => { console.error(e); document.body.dataset.v = 'ask'; $('#wait').textContent = e.message; f.a.value = a; });
}
export const spring = (v = 0, w = 4) => ({ x: v, v: 0, to: v, w, step(dt) { const a = this.w * this.w * (this.to - this.x) - 2 * this.w * this.v; this.v += a * dt; this.x += this.v * dt; return this.x; } });
export function loop(f) { let last = performance.now(); const go = t => { const dt = Math.min(.033, (t - last) / 1000); last = t; f(t / 1000, dt); requestAnimationFrame(go); }; requestAnimationFrame(go); }
