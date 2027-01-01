/* decode.js: opens pictures away from the page, so scrolling never waits for one. Each comes back in strips that are quick to hand to the graphics card. */
const OPT = { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }, ROWS = 256;
async function strips(blob) { const b = await createImageBitmap(blob, OPT), out = [], w = b.width, h = b.height; if (h <= ROWS * 1.5 || w * h < 3e5) return { w, h, s: [[0, b]] }; for (let y = 0; y < h; y += ROWS) out.push([y, await createImageBitmap(b, 0, y, w, Math.min(ROWS, h - y), OPT)]); b.close(); return { w, h, s: out }; }
/* the mesh of one picture: flat parts (walls, roofs, road) become large triangles, edges and leaves keep every point. flat is one bit per 4 x 4 block. */
function mesh(w, h, flat) {
  const N = 4, bw = Math.floor((w - 1) / N), bh = Math.floor((h - 1) / N), raw = atob(flat), is = (x, y) => x >= 0 && y >= 0 && x < bw && y < bh && (raw.charCodeAt((y * bw + x) >> 3) >> ((y * bw + x) & 7)) & 1, a = new Uint32Array((w - 1) * (h - 1) * 6); let n = 0;
  const cell = (x, y) => { const i = y * w + x; a[n++] = i; a[n++] = i + 1; a[n++] = i + w; a[n++] = i + 1; a[n++] = i + w + 1; a[n++] = i + w; };
  for (let by = 0; by <= bh; by++) for (let bx = 0; bx <= bw; bx++) { const x = bx * N, y = by * N, i = y * w + x;
    if (!is(bx, by)) { for (let v = y; v < Math.min(y + N, h - 1); v++) for (let u = x; u < Math.min(x + N, w - 1); u++) cell(u, v); continue; }
    const T = is(bx, by - 1), R = is(bx + 1, by), B = is(bx, by + 1), L = is(bx - 1, by), p = i + N, q = i + N * w, r = q + N;
    if (T && R && B && L) { a[n++] = i; a[n++] = p; a[n++] = q; a[n++] = p; a[n++] = r; a[n++] = q; continue; }
    const c = i + 2 * w + 2, side = (from, step, whole) => { if (whole) { a[n++] = c; a[n++] = from; a[n++] = from + step * N; } else for (let k = 0; k < N; k++) { a[n++] = c; a[n++] = from + step * k; a[n++] = from + step * (k + 1); } };
    side(i, 1, T); side(p, w, R); side(r, -1, B); side(q, -w, L); }
  return a.slice(0, n);
}
async function open(files, flat) { const e = await Promise.all(Object.entries(files).map(async ([k, b]) => [k, await strips(b)])), pics = Object.fromEntries(e); return { pics, idx: flat ? mesh(pics.d.w, pics.d.h, flat) : null }; }
if (typeof document === 'undefined') onmessage = async ({ data: { n, files, flat } }) => { try { const r = await open(files, flat), move = Object.values(r.pics).flatMap(p => p.s.map(q => q[1])); if (r.idx) move.push(r.idx.buffer); postMessage({ n, r }, move); } catch (e) { postMessage({ n, bad: String(e) }); } };
else window.Decode = open;
