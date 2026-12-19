// Film Stock Lab look engine (JS port of engine.py). Works on one pixel [r,g,b] in 0..1.
const FSL = (() => {
  const LW = [0.2126, 0.7152, 0.0722];
  const cl = v => v < 0 ? 0 : v > 1 ? 1 : v;
  const luma = c => c[0] * LW[0] + c[1] * LW[1] + c[2] * LW[2];
  const mod = (a, n) => ((a % n) + n) % n;
  function rgb2hsv(r, g, b) {
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    let h = 0;
    if (d > 1e-9) {
      const rc = (mx - r) / d, gc = (mx - g) / d, bc = (mx - b) / d;
      if (r === mx) h = bc - gc; else if (g === mx) h = 2 + rc - bc; else h = 4 + gc - rc;
      h = mod(h / 6, 1) * 360;
    }
    return [h, mx > 1e-9 ? d / mx : 0, mx];
  }
  function hsv2rgb(h, s, v) {
    h = mod(h, 360) / 60; let i = Math.floor(h); const f = h - i;
    const p = v * (1 - s), q = v * (1 - s * f), t = v * (1 - s * (1 - f));
    i = mod(i, 6);
    return [[v, t, p], [q, v, p], [p, v, t], [p, q, v], [t, p, v], [v, p, q]][i];
  }
  function hmapAt(h, pts) {
    const P = pts.slice().sort((a, b) => a[0] - b[0]);
    const E = P.concat([[P[0][0] + 360].concat(P[0].slice(1))]);
    const q = h < E[0][0] ? h + 360 : h;
    let i = 0;
    for (let k = 0; k < E.length - 1; k++) if (E[k][0] <= q) i = k;
    const a = E[i], b = E[i + 1], t = cl((q - a[0]) / (b[0] - a[0]));
    const ds = mod(b[1] - a[1] + 180, 360) - 180;
    return [a[1] + ds * t, a[2] + (b[2] - a[2]) * t, a[3] + (b[3] - a[3]) * t];
  }
  const sc = (x, k, p) => { x = cl(x); return x < p ? p * Math.pow(Math.max(x, 0) / p, k) : 1 - (1 - p) * Math.pow(Math.max(1 - x, 0) / (1 - p), k); };

  function apply(c, p) {
    let x = [cl(c[0]), cl(c[1]), cl(c[2])];
    const mode = p.mode || "color";
    const [R, G, B] = x;
    if (mode === "aero") {
      const a = p.aero;
      const ir = cl(a.r * R + a.g * G + a.b * B);
      const n = [ir, (a.gr ?? 0.85) * R, (a.bg ?? 0.6) * G + (a.bb ?? 0.4) * B], m = a.mix ?? 1;
      x = x.map((v, i) => v + (n[i] - v) * m);
    } else if (mode === "bw" || mode === "irbw") {
      const w = p.mono || LW;
      let y = x[0] * w[0] + x[1] * w[1] + x[2] * w[2];
      y = cl(y); x = [y, y, y];
    } else if (mode === "gmap") {
      const y = luma(x), st = p.gmap;
      let j = 0; while (j < st.length - 2 && y > st[j + 1][0]) j++;
      const a = st[j], b = st[j + 1], t = cl((y - a[0]) / (b[0] - a[0]));
      x = [1, 2, 3].map(k => a[k] + (b[k] - a[k]) * t);
    }
    if (p.exp) x = x.map(v => Math.pow(cl(Math.pow(v, 2.4) * Math.pow(2, p.exp)), 1 / 2.4));
    const t = p.temp || 0, tn = p.tint || 0;
    if (mode !== "bw" && mode !== "irbw" && (t || tn)) x = [cl(x[0] * (1 + 0.08 * t)), cl(x[1] * (1 - 0.06 * tn)), cl(x[2] * (1 - 0.1 * t))];
    if (p.gam) x = x.map((v, i) => Math.pow(cl(v), p.gam[i]));
    const k = p.con ?? 1, piv = p.pivot ?? 0.42;
    if (k !== 1) x = x.map(v => sc(v, k, piv));
    const sat = p.sat ?? 1, hs = p.hsat ?? 1;
    if (mode !== "bw" && mode !== "irbw" && (sat !== 1 || hs !== 1)) {
      const y = luma(x), se = sat * (1 + (hs - 1) * y * y);
      x = x.map(c => cl(y + (c - y) * se));
    }
    if (p.sh || p.hi) {
      const y = luma(x);
      if (p.sh) x = x.map((c, i) => c + p.sh[i] * (1 - y) ** 2);
      if (p.hi) x = x.map((c, i) => c + p.hi[i] * y * y);
      x = x.map(cl);
    }
    if (p.tone) { const y = luma(x); x = p.tone.map(tv => cl(y * tv)); }
    const lift = p.lift || 0, roll = p.roll ?? 1;
    x = x.map(c => cl(lift + c * (roll - lift)));
    // per-channel lift / gamma / gain (used by looks made with the reference matcher). Global and smooth.
    if (p.lgg) { const [Lf, Gm, Gn] = p.lgg; x = x.map((v, c) => cl(Lf[c] + (Gn[c] - Lf[c]) * Math.pow(cl(v), Gm[c]))); if (p.lggSat != null && p.lggSat !== 1) { const y = luma(x); x = x.map(v => cl(y + (v - y) * p.lggSat)); } }
    // channel mixer: rows sum to 1 so neutral greys stay neutral. Global and smooth, no colour keying anywhere.
    if (p.mat) { const m = p.mat; x = [0, 1, 2].map(r => cl(m[r][0] * x[0] + m[r][1] * x[1] + m[r][2] * x[2])); }
    return x;
  }

  // Build an N^3 LUT as Float32Array, R fastest (cube order)
  function buildLUT(p, N = 33) {
    const out = new Float32Array(N * N * N * 3); let o = 0;
    for (let b = 0; b < N; b++) for (let g = 0; g < N; g++) for (let r = 0; r < N; r++) {
      const v = apply([r / (N - 1), g / (N - 1), b / (N - 1)], p);
      out[o++] = v[0]; out[o++] = v[1]; out[o++] = v[2];
    }
    return out;
  }
  function cubeText(name, lut, N = 33) {
    const L = [`TITLE "Film Stock Lab - ${name}"`, "# Film Stock Lab look emulation. Input: Rec.709 / Gamma 2.4 display-referred.", `LUT_3D_SIZE ${N}`, "DOMAIN_MIN 0.0 0.0 0.0", "DOMAIN_MAX 1.0 1.0 1.0"];
    for (let i = 0; i < lut.length; i += 3) L.push(`${lut[i].toFixed(4)} ${lut[i + 1].toFixed(4)} ${lut[i + 2].toFixed(4)}`);
    return L.join("\n") + "\n";
  }
  // Apply LUT (trilinear) to RGBA Uint8ClampedArray -> new array; mix 0..1
  function applyLUT(src, dst, lut, N, mix) {
    const s = (N - 1) / 255, N2 = N * N;
    for (let i = 0; i < src.length; i += 4) {
      const fr = src[i] * s, fg = src[i + 1] * s, fb = src[i + 2] * s;
      const r0 = Math.min(fr | 0, N - 2), g0 = Math.min(fg | 0, N - 2), b0 = Math.min(fb | 0, N - 2);
      const dr = fr - r0, dg = fg - g0, db = fb - b0;
      const base = (b0 * N2 + g0 * N + r0) * 3;
      for (let c = 0; c < 3; c++) {
        const i000 = base + c, i100 = i000 + 3, i010 = i000 + N * 3, i110 = i010 + 3;
        const i001 = i000 + N2 * 3, i101 = i001 + 3, i011 = i001 + N * 3, i111 = i011 + 3;
        const c00 = lut[i000] + (lut[i100] - lut[i000]) * dr, c10 = lut[i010] + (lut[i110] - lut[i010]) * dr;
        const c01 = lut[i001] + (lut[i101] - lut[i001]) * dr, c11 = lut[i011] + (lut[i111] - lut[i011]) * dr;
        const c0 = c00 + (c10 - c00) * dg, c1 = c01 + (c11 - c01) * dg;
        const v = (c0 + (c1 - c0) * db) * 255;
        dst[i + c] = src[i + c] + (v - src[i + c]) * mix;
      }
      dst[i + 3] = 255;
    }
  }
  return { apply, buildLUT, cubeText, applyLUT };
})();
if (typeof module !== "undefined") module.exports = FSL;
