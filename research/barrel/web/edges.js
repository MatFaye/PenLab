/* 第二种跟踪器（网页版）：浅色笔、深色背景。与 ../edges.py 同一算法，无依赖，可放进 Worker。
   const t = new PenEdges.Tracker(W, H, X0, Y0);  t.feed(rgba, 秒)  → {ok,t,cap,axis,w,sg}
   坐标是原画面像素；axis 指向笔帽。输入必须是固定裁切，不含笔尖、影子和纸面。 */
(function (root) {
'use strict';
const HW = 44, ST = .25, NS = Math.round(2 * HW / ST) + 1, C0 = NS >> 1;
const median = a => { const b = Float64Array.from(a).sort(), n = b.length; return n ? (n & 1 ? b[n >> 1] : (b[n / 2 - 1] + b[n / 2]) / 2) : NaN; };
const pct = (a, p) => { const b = Float64Array.from(a).sort(), x = (b.length - 1) * p / 100, i = Math.floor(x); return i + 1 < b.length ? b[i] + (x - i) * (b[i + 1] - b[i]) : b[i]; };
function robust(x, y) {                       // y = a + b x，抗离群
  const n = x.length; let a = median(y), b = 0, s = 0;
  for (let it = 0; it <= 25; it++) {
    const d = new Float64Array(n); for (let i = 0; i < n; i++) d[i] = Math.abs(y[i] - a - b * x[i]);
    s = 1.48 * median(d); if (it === 25) break;
    const g = Math.max(.05, s); let S = 0, X = 0, Y = 0, XX = 0, XY = 0;
    for (let i = 0; i < n; i++) { const q = d[i] / (2 * g), v = 1 / (1 + q * q) ** 2; S += v; X += v * x[i]; Y += v * y[i]; XX += v * x[i] * x[i]; XY += v * x[i] * y[i]; }
    const D = S * XX - X * X; b = (S * XY - X * Y) / D; a = (Y - b * X) / S;
  }
  return [a, b, s];
}
function solve(M) {                           // 高斯消元，M 是 n×(n+1)
  const n = M.length;
  for (let i = 0; i < n; i++) { let p = i; for (let k = i + 1; k < n; k++) if (Math.abs(M[k][i]) > Math.abs(M[p][i])) p = k; [M[i], M[p]] = [M[p], M[i]]; const d = M[i][i] || 1e-12; for (let k = i + 1; k < n; k++) { const f = M[k][i] / d; if (f) for (let j = i; j <= n; j++) M[k][j] -= f * M[i][j]; } }
  const x = new Array(n).fill(0); for (let i = n - 1; i >= 0; i--) { let s = M[i][n]; for (let j = i + 1; j < n; j++) s -= M[i][j] * x[j]; x[i] = s / (M[i][i] || 1e-12); } return x;
}
class Tracker {
  constructor(W, H, X0 = 0, Y0 = 0) { this.W = W; this.H = H; this.X0 = X0; this.Y0 = Y0; this.G = new Float32Array(W * H); this.L = new Float32Array(W * H); this.q = 4; this.w = W >> 2; this.h = H >> 2; }
  at(A, x, y) {                               // 双线性，边界夹住
    const W = this.W, H = this.H; x = Math.min(W - 1.001, Math.max(0, x)); y = Math.min(H - 1.001, Math.max(0, y));
    const i = x | 0, j = y | 0, u = x - i, v = y - j, k = j * W + i; return (A[k] * (1 - u) + A[k + 1] * u) * (1 - v) + (A[k + W] * (1 - u) + A[k + W + 1] * u) * v;
  }
  find(px) {                                  // 缩小四倍找最大的白色长条
    const { w, h, W, q } = this, m = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0; for (let b = 0; b < q; b++) for (let a = 0; a < q; a++) { const k = ((y * q + b) * W + x * q + a) * 4, R = px[k], B = px[k + 2]; s += Math.max(0, B - 1.2 * Math.max(0, R - B)); } m[y * w + x] = s / 16 > 125 ? 1 : 0; }
    const er = new Uint8Array(w * h), op = new Uint8Array(w * h);     // 去掉细碎的白点
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { let v = 1; for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) v &= m[(y + b) * w + x + a]; er[y * w + x] = v; }
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) if (er[y * w + x]) for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) op[(y + b) * w + x + a] = 1;
    const seen = new Uint8Array(w * h); let best = null;
    for (let s = 0; s < w * h; s++) {
      if (!op[s] || seen[s]) continue; const st = [s], P = []; seen[s] = 1;
      while (st.length) { const k = st.pop(), x = k % w, y = (k - x) / w; P.push(x, y); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) { const X = x + a, Y = y + b, j = Y * w + X; if (X >= 0 && Y >= 0 && X < w && Y < h && op[j] && !seen[j]) { seen[j] = 1; st.push(j); } } }
      const n = P.length / 2; if (n * 16 < 2500 || best && n <= best.n) continue;
      let cx = 0, cy = 0, a = 0, b = 0, c = 0; for (let i = 0; i < n; i++) { cx += P[2 * i]; cy += P[2 * i + 1]; } cx /= n; cy /= n;
      for (let i = 0; i < n; i++) { const u = P[2 * i] - cx, v = P[2 * i + 1] - cy; a += u * u; b += u * v; c += v * v; }
      a /= n; b /= n; c /= n;
      const r = Math.hypot((a - c) / 2, b), l1 = (a + c) / 2 + r, l2 = Math.max(1e-6, (a + c) / 2 - r); if (Math.sqrt(l1 / l2) <= 2.2) continue;
      const t = .5 * Math.atan2(2 * b, a - c); let ux = Math.cos(t), uy = Math.sin(t); if (uy > 0) { ux = -ux; uy = -uy; }
      let top = -1e9; for (let i = 0; i < n; i++) top = Math.max(top, (P[2 * i] - cx) * ux + (P[2 * i + 1] - cy) * uy);
      best = { n, ax: ux, ay: uy, cx: (cx + top * ux + .5) * q - .5, cy: (cy + top * uy + .5) * q - .5 };
    }
    return best;
  }
  feed(px, t) {
    const { W, H, G, L, X0, Y0 } = this, out = { t, ok: false };
    for (let i = 0, k = 0; i < W * H; i++, k += 4) { G[i] = px[k + 1]; L[i] = Math.max(px[k], px[k + 1], px[k + 2]); }
    const b = this.find(px); if (!b) return out;
    let cx = b.cx, cy = b.cy, ax = b.ax, ay = b.ay, E = null;
    const g = new Float64Array(NS);
    for (let it = 0; it < 4; it++) {
      const nx = -ay, ny = ax, S = [[[], []], [[], []]];
      for (let d = 34; d < 260; d += 2) {
        const x0 = cx - d * ax, y0 = cy - d * ay, xa = x0 - HW * nx, ya = y0 - HW * ny, xb = x0 + HW * nx, yb = y0 + HW * ny;
        if (Math.min(xa, xb) <= 1 || Math.max(xa, xb) >= W - 2 || Math.min(ya, yb) <= 1 || Math.max(ya, yb) >= H - 2) continue;
        for (let i = 0; i < NS; i++) { const s = -HW + i * ST; g[i] = this.at(G, x0 + s * nx, y0 + s * ny); }
        const mid = pct(g.subarray(C0 - 40, C0 + 41), 75);
        for (let j = 0; j < 2; j++) {
          let mx = 0; for (let i = 0; i < 24; i++) { const s = j ? HW - i * ST : -HW + i * ST, v = this.at(L, x0 + s * nx, y0 + s * ny); if (v > mx) mx = v; }
          if (mx >= 95) continue;                                  // 外侧不是深色（碰到手或别的东西）
          const row = i => j ? g[NS - 1 - i] : g[i], z = new Float64Array(24); for (let i = 0; i < 24; i++) z[i] = row(i);
          const bg = median(z), lv = bg + .45 * (mid - bg);
          for (let i = 0; i < C0 - 1; i++) if (row(i) < lv && row(i + 1) >= lv) { const u = i + (lv - row(i)) / (row(i + 1) - row(i) + 1e-6); S[j][0].push(d); S[j][1].push(j ? HW - u * ST : -HW + u * ST); break; }
        }
      }
      if (S[0][0].length < 14 || S[1][0].length < 14) return out;
      E = [robust(S[0][0], S[0][1]), robust(S[1][0], S[1][1])];
      const m0 = (E[0][0] + E[1][0]) / 2, m1 = (E[0][1] + E[1][1]) / 2; cx += m0 * nx; cy += m0 * ny; ax -= m1 * nx; ay -= m1 * ny; const r = Math.hypot(ax, ay); ax /= r; ay /= r;
    }
    const nx = -ay, ny = ax, wd = E[1][0] - E[0][0], M = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]], r = new Float64Array(240); let n = 0;
    for (let k = 0; k < 13; k++) {                                 // 笔帽端点：13 条平行线的末端，拟合成弧
      const of = (-.3 + .05 * k) * wd; for (let i = 0; i < 240; i++) { const s = -30 + i * .25; r[i] = this.at(G, cx + of * nx + s * ax, cy + of * ny + s * ay); }
      const bg = median(r.subarray(220)), lv = bg + .45 * (median(r.subarray(0, 30)) - bg); let hit = -1; for (let i = 0; i < 239; i++) if (r[i] >= lv && r[i + 1] < lv) hit = i;
      if (hit < 0) continue; n++; const v = -30 + .25 * hit + .25 * (r[hit] - lv) / (r[hit] - r[hit + 1]), p = [1, of, of * of]; for (let a = 0; a < 3; a++) { for (let c = 0; c < 3; c++) M[a][c] += p[a] * p[c]; M[a][3] += p[a] * v; }
    }
    if (n < 9) return out;
    const c0 = solve(M)[0]; return { t, ok: true, cap: [cx + c0 * ax + X0, cy + c0 * ay + Y0], axis: [ax, ay], w: wd, sg: [E[0][2], E[1][2]] };
  }
}
root.PenEdges = { Tracker, median, pct, solve };
})(typeof self !== 'undefined' ? self : globalThis);
if (typeof module !== 'undefined') module.exports = globalThis.PenEdges;
