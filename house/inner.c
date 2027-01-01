/* The two sums the roof fit asks for thousands of times. solve.py and rules.py do the same in numpy when this can't be loaded.
   Build: gcc -O3 -march=x86-64-v2 -shared -fPIC -nostdlib -o inner.so inner.c   (no libraries, so it runs on any 64-bit Intel or AMD Linux) */
static double ab(double v) { return v < 0 ? -v : v; }
static double err(double e) { e *= e; return e / (e + .2); }

/* cost of the roof R with each of k blocks added. P: k x w planes (slope along u, slope along v, height). r: k x 4. See Scene.cost. */
void costs(int N, int n, int m, const double *u, const double *v, const double *z, const double *wt, const double *cov, double lw, double unc, const double *R, int k, int w, const double *P, const double *r, double *out)
{
    double all = unc;
    for (int i = 0; i < N; i++) all += i < n ? 1.05 * wt[i] * err(z[i] - R[i]) : i < m ? (R[i] > z[i] + 2.5 && R[i] > 0 ? lw : 0) : (R[i] > -50 ? cov[i - m] : 0);
    for (int c = 0; c < k; c++) {
        const double *p = P + c * w * 3, *q = r + c * 4; double s = all;
        for (int i = 0; i < N; i++) {
            if (u[i] < q[0] || u[i] > q[2] || v[i] < q[1] || v[i] > q[3]) continue;
            double t = 1e9; for (int j = 0; j < w; j++) { double h = p[j * 3] * u[i] + p[j * 3 + 1] * v[i] + p[j * 3 + 2]; if (h < t) t = h; }
            double o = R[i]; if (t <= o) continue;
            if (i < n) s += 1.05 * wt[i] * (err(z[i] - t) - err(z[i] - o));
            else if (i < m) s += lw * ((t > z[i] + 2.5 && t > 0) - (o > z[i] + 2.5 && o > 0));
            else s += cov[i - m] * ((t > -50) - (o > -50));
        }
        out[c] = s;
    }
}

static double ledge(double h)
{
    static const double X[5] = {.12, .4, 1.8, 3.5, 8}, Y[5] = {0, 1, 1, .15, .05};
    if (h <= X[0]) return Y[0];
    for (int i = 1; i < 5; i++) if (h <= X[i]) return Y[i - 1] + (Y[i] - Y[i - 1]) * (h - X[i - 1]) / (X[i] - X[i - 1]);
    return Y[4];
}
static double at(const double *p, int w, double u, double v)
{
    double t = 1e9; for (int j = 0; j < w; j++) { double h = p[j * 3] * u + p[j * 3 + 1] * v + p[j * 3 + 2]; if (h < t) t = h; } return t;
}

/* ledges, joints and slots of b blocks on an H x W grid. U, V: b pointers to the grid in each block's own axes. own: room for H x W. See Rules.joints. */
void joints(int H, int W, int b, int w, const double **U, const double **V, const double *P, const double *r, int *own, double *out)
{
    double bad = 0, joint = 0, slot = 0; int N = H * W;
    for (int i = 0; i < N; i++) {
        double top = 0; own[i] = -1;
        for (int k = 0; k < b; k++) {
            double u = U[k][i], v = V[k][i]; const double *q = r + k * 4;
            if (u < q[0] || u > q[2] || v < q[1] || v > q[3]) continue;
            double t = at(P + k * w * 3, w, u, v); if (own[i] < 0 || t > top) { top = t; own[i] = k; }
        }
    }
    for (int y = 0; y < H; y++) for (int x = 0; x < W; x++) for (int d = 0; d < 2; d++) {
        if (d ? y == H - 1 : x == W - 1) continue;
        int a = y * W + x, c = a + (d ? W : 1), i = own[a], j = own[c]; if (i < 0 || j < 0 || i == j) continue;
        const double *pi = P + i * w * 3, *pj = P + j * w * 3;
        double p = at(pi, w, U[i][a], V[i][a]) - at(pj, w, U[j][a], V[j][a]), q = at(pi, w, U[i][c], V[i][c]) - at(pj, w, U[j][c], V[j][c]);
        joint += 1; if (p * q > 0) { p = ab(p); q = ab(q); bad += ledge(p < q ? p : q); }
    }
    for (int d = 0; d < 2; d++) { int s = d ? 1 : W; /* across rows, then across columns */
        for (int y = d ? 0 : 2; y < (d ? H : H - 2); y++) for (int x = d ? 2 : 0; x < (d ? W - 2 : W); x++) { int i = y * W + x; slot += own[i] < 0 && (own[i - s] >= 0 || own[i - 2 * s] >= 0) && (own[i + s] >= 0 || own[i + 2 * s] >= 0); }
    }
    out[0] = bad; out[1] = joint; out[2] = slot;
}
