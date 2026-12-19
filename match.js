// Film Stock Lab: reference-grade matcher. Pure code, no AI and no colour keying.
// The match is a smooth global model (per-channel lift / gamma / gain + saturation), so whatever it does it does to the whole
// frame evenly. Guardrails stop it from tinting whites or rotating hues (reds can't drift to gold, whites can't go orange).
// Each attempt is scored on the actual graded image against the reference image, the best attempt wins.
const FSLMatch = (() => {
  const cl = v => v < 0 ? 0 : v > 1 ? 1 : v;
  // ---- colour science: display (gamma 2.4, Rec.709 primaries, D65) -> CIE Lab
  const LT = new Float64Array(4097); for (let i = 0; i <= 4096; i++) LT[i] = Math.pow(i / 4096, 2.4);
  const lin = v => { v = cl(v) * 4096; const i = v | 0, f = v - i; return i >= 4096 ? 1 : LT[i] + (LT[i + 1] - LT[i]) * f; };
  const fLab = t => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
  function lab(r, g, b) {
    const R = lin(r), G = lin(g), B = lin(b);
    const X = (0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047, Y = 0.2126 * R + 0.7152 * G + 0.0722 * B, Z = (0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883;
    const fx = fLab(X), fy = fLab(Y), fz = fLab(Z);
    return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
  }
  const hueDeg = (a, b) => Math.atan2(b, a) * 180 / Math.PI;
  const hueDiff = (h1, h2) => Math.abs(((h1 - h2 + 540) % 360) - 180);

  // ---- the model. th = [lift r,g,b, gamma r,g,b, gain r,g,b, sat]
  const IDENT = [0, 0, 0, 1, 1, 1, 1, 1, 1, 1];
  const LO = [-0.08, -0.08, -0.08, 0.65, 0.65, 0.65, 0.75, 0.75, 0.75, 0.45];
  const HI = [0.12, 0.12, 0.12, 1.5, 1.5, 1.5, 1.25, 1.25, 1.25, 1.6];
  function model(v, th, out) {
    out = out || [0, 0, 0];
    for (let c = 0; c < 3; c++) { const x = cl(v[c]); out[c] = th[c] + (th[6 + c] - th[c]) * Math.pow(x, th[3 + c]); }
    const y = 0.2126 * out[0] + 0.7152 * out[1] + 0.0722 * out[2], s = th[9];
    for (let c = 0; c < 3; c++) out[c] = cl(y + (out[c] - y) * s);
    return out;
  }

  // ---- image statistics (from an RGBA byte array, sampled)
  const QS = [0.02, 0.1, 0.25, 0.5, 0.75, 0.9, 0.98];
  function samplePixels(data, n = 1600) {
    const total = data.length / 4, step = Math.max(1, Math.floor(total / n)), px = [];
    for (let i = 0; i < total; i += step) { const k = i * 4; px.push([data[k] / 255, data[k + 1] / 255, data[k + 2] / 255]); }
    return px;
  }
  function stats(labs) {
    const L = labs.map(p => p[0]).sort((a, b) => a - b), n = L.length, q = QS.map(t => L[Math.min(n - 1, Math.floor(t * n))]);
    const t1 = L[Math.floor(n / 3)], t2 = L[Math.floor(2 * n / 3)], band = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    let C = 0;
    for (const [l, a, b] of labs) { const k = l < t1 ? 0 : l < t2 ? 1 : 2; band[k][0] += a; band[k][1] += b; band[k][2]++; C += Math.hypot(a, b); }
    return { q, band: band.map(([a, b, m]) => [a / Math.max(1, m), b / Math.max(1, m)]), C: C / n, L };
  }
  const statsOf = px => stats(px.map(p => lab(p[0], p[1], p[2])));
  function compare(sg, sr) {
    let tone = 0; for (let i = 0; i < QS.length; i++) tone += (sg.q[i] - sr.q[i]) ** 2; tone = Math.sqrt(tone / QS.length);
    const bands = sg.band.map((b, k) => Math.hypot(b[0] - sr.band[k][0], b[1] - sr.band[k][1]));
    const colour = (bands[0] + bands[1] + bands[2]) / 3, sat = Math.abs(sg.C - sr.C);
    return { tone, bands, colour, sat, score: 0.5 * tone + colour + 0.3 * sat };
  }

  // ---- guardrails, measured on the model itself
  const GUARD_COLOURS = [["red", [0.8, 0.15, 0.12]], ["orange", [0.9, 0.5, 0.15]], ["yellow", [0.9, 0.85, 0.2]], ["green", [0.2, 0.6, 0.25]], ["cyan", [0.2, 0.7, 0.8]], ["blue", [0.15, 0.3, 0.8]], ["magenta", [0.75, 0.2, 0.7]], ["skin", [0.85, 0.62, 0.5]], ["sky", [0.45, 0.65, 0.9]]];
  function guards(th, opt) {
    const o = [0, 0, 0];
    let white = 0; for (const g of [0.6, 0.75, 0.9, 0.97]) { model([g, g, g], th, o); const L = lab(o[0], o[1], o[2]); white = Math.max(white, Math.hypot(L[1], L[2])); }
    let shadow = 0; for (const g of [0.06, 0.15, 0.3]) { model([g, g, g], th, o); const L = lab(o[0], o[1], o[2]); shadow = Math.max(shadow, Math.hypot(L[1], L[2])); }
    let hue = 0, worst = "";
    for (const [name, c] of GUARD_COLOURS) { const a = lab(...c); model(c, th, o); const b = lab(o[0], o[1], o[2]); const d = hueDiff(hueDeg(a[1], a[2]), hueDeg(b[1], b[2])); if (d > hue) { hue = d; worst = name; } }
    const pen = Math.max(0, white - opt.whiteTol) ** 2 * 4 + Math.max(0, shadow - opt.shadowTol) ** 2 * 2 + Math.max(0, hue - opt.hueTol) ** 2 * 0.5;
    return { white, shadow, hue, worst, pen, ok: white <= opt.whiteTol + 0.05 && shadow <= opt.shadowTol + 0.05 && hue <= opt.hueTol + 0.05 };
  }

  // ---- evaluate one parameter set against the reference
  function prep(srcPx) { if (srcPx._ln) return srcPx; srcPx._ln = srcPx.map(p => p.map(v => Math.log(Math.max(1e-6, cl(v))))); return srcPx; }
  function evaluate(th, srcPx, refStats, opt) {
    prep(srcPx); const ln = srcPx._ln, o = [0, 0, 0], labs = new Array(srcPx.length), s = th[9];
    for (let i = 0; i < srcPx.length; i++) {
      const l = ln[i];
      for (let c = 0; c < 3; c++) o[c] = th[c] + (th[6 + c] - th[c]) * Math.exp(th[3 + c] * l[c]);
      const y = 0.2126 * o[0] + 0.7152 * o[1] + 0.0722 * o[2];
      labs[i] = lab(cl(y + (o[0] - y) * s), cl(y + (o[1] - y) * s), cl(y + (o[2] - y) * s));
    }
    const m = compare(stats(labs), refStats), g = guards(th, opt);
    return { th: th.slice(), m, g, loss: m.score + g.pen };
  }

  // ---- one attempt: pattern search from a start point (deterministic per seed)
  function rng(seed) { let s = seed >>> 0 || 1; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; }
  function attempt(srcPx, refStats, opt, seed) {
    const R = rng(seed * 7919 + 13);
    let th = seed === 0 ? IDENT.slice() : IDENT.map((v, i) => Math.min(HI[i], Math.max(LO[i], v + (R() - 0.5) * (HI[i] - LO[i]) * 0.45)));
    // start inside the guardrails: pull a random start back toward neutral until it is allowed
    for (let k = 0; k < 12 && !guards(th, opt).ok; k++) th = th.map((v, i) => v + (IDENT[i] - v) * 0.35);
    if (!guards(th, opt).ok) th = IDENT.slice();
    let best = evaluate(th, srcPx, refStats, opt), step = (HI.map((h, i) => (h - LO[i]) * 0.12));
    for (let it = 0; it < 40 && Math.max(...step) > 0.003; it++) {
      let improved = false;
      for (let i = 0; i < th.length; i++) for (const dir of [1, -1]) {
        const t = best.th.slice(); t[i] = Math.min(HI[i], Math.max(LO[i], t[i] + dir * step[i]));
        if (t[i] === best.th[i]) continue;
        const e = evaluate(t, srcPx, refStats, opt);
        if (e.g.ok && e.loss < best.loss - 1e-6) { best = e; improved = true; } // only ever move to grades that pass the guardrails
      }
      if (!improved) step = step.map(s => s * 0.5);
    }
    return best;
  }

  // ---- run several attempts per round; repeat rounds until under the threshold or out of rounds; pick the best
  async function run(srcPx, refPx, opt, onAttempt) {
    const refStats = statsOf(refPx), all = [];
    const base = evaluate(IDENT, srcPx, refStats, opt);
    for (let round = 0; round < opt.rounds; round++) {
      for (let k = 0; k < opt.attempts; k++) {
        const seed = round * opt.attempts + k;
        const r = attempt(srcPx, refStats, opt, seed); r.round = round + 1; r.n = all.length + 1; all.push(r);
        if (onAttempt) onAttempt(r, all); await new Promise(res => setTimeout(res, 0));
      }
      const ok = all.filter(r => r.g.ok).sort((a, b) => a.m.score - b.m.score);
      if (ok.length && ok[0].m.score <= opt.threshold) break;
    }
    const ok = all.filter(r => r.g.ok).sort((a, b) => a.m.score - b.m.score);
    const best = ok[0] || base; // never hand back a grade that breaks the guardrails
    return { best, all, base, refStats };
  }
  return { lab, model, IDENT, samplePixels, statsOf, stats, compare, guards, evaluate, run, GUARD_COLOURS };
})();
if (typeof module !== "undefined") module.exports = FSLMatch;
