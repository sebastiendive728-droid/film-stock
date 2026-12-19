// Camera log profiles -> Rec.709 Gamma 2.4 display. Mirrors src/logs.py (published manufacturer formulas).
const FSLLog = (() => {
  const D65 = [0.3127, 0.3290];
  const G = {
    rec709: [[0.640, 0.330], [0.300, 0.600], [0.150, 0.060]], rec2020: [[0.708, 0.292], [0.170, 0.797], [0.131, 0.046]],
    sgamut: [[0.730, 0.280], [0.140, 0.855], [0.100, -0.050]], sgamut3cine: [[0.766, 0.275], [0.225, 0.800], [0.089, -0.087]],
    cinemagamut: [[0.740, 0.270], [0.170, 1.140], [0.080, -0.100]], awg3: [[0.6840, 0.3130], [0.2210, 0.8480], [0.0861, -0.1020]],
    awg4: [[0.7347, 0.2653], [0.1424, 0.8576], [0.0991, -0.0308]], vgamut: [[0.730, 0.280], [0.165, 0.840], [0.100, -0.030]],
    dgamut: [[0.71, 0.31], [0.21, 0.88], [0.09, -0.08]], bmdwg5: [[0.7177215, 0.3171181], [0.2280410, 0.8615690], [0.1005841, -0.0820452]],
    redwg: [[0.780308, 0.304253], [0.121595, 1.493994], [0.095612, -0.084589]],
  };
  const inv3 = m => { const [a, b, c, d, e, f, g, h, i] = m.flat(), A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g, det = a * A + b * B + c * C;
    return [[A, -(b * i - c * h), b * f - c * e], [B, a * i - c * g, -(a * f - c * d)], [C, -(a * h - b * g), a * e - b * d]].map(r => r.map(v => v / det)); };
  const mul = (A, B) => A.map(r => B[0].map((_, j) => r.reduce((s, v, k) => s + v * B[k][j], 0)));
  function rgb2xyz(p) { const P = [0, 1, 2].map(r => p.map(([x, y]) => [x / y, 1, (1 - x - y) / y][r])), W = [D65[0] / D65[1], 1, (1 - D65[0] - D65[1]) / D65[1]], Pi = inv3(P), S = Pi.map(r => r[0] * W[0] + r[1] * W[1] + r[2] * W[2]); return P.map(r => r.map((v, j) => v * S[j])); }
  const to709 = g => mul(inv3(rgb2xyz(G.rec709)), rgb2xyz(G[g]));
  const l2f = y => (y * 1023 - 64) / 876, log10 = Math.log10;
  const slog = y => { y = l2f(y); const cut = 0.432699 * log10(0.037584) + 0.616596 + 0.03; return (y >= cut ? 10 ** ((y - 0.616596 - 0.03) / 0.432699) - 0.037584 : (y - 0.030001222851889303) / 5) * 0.9; };
  const C = {
    slog2: y => slog(y) * 219 / 155,
    slog3: y => y >= 171.2102946929 / 1023 ? 10 ** ((y * 1023 - 420) / 261.5) * 0.19 - 0.01 : (y * 1023 - 95) * 0.01125 / (171.2102946929 - 95),
    clog: y => { y = l2f(y); return (y < 0.0730597 ? -(10 ** ((0.0730597 - y) / 0.529136) - 1) / 10.1596 : (10 ** ((y - 0.0730597) / 0.529136) - 1) / 10.1596) * 0.9; },
    clog2: y => { y = l2f(y); return (y < 0.035388128 ? -(10 ** ((0.035388128 - y) / 0.281863093) - 1) / 87.09937546 : (10 ** ((y - 0.035388128) / 0.281863093) - 1) / 87.09937546) * 0.9; },
    clog3: y => { y = l2f(y); return (y < 0.04076162 ? -(10 ** ((0.07623209 - y) / 0.42889912) - 1) / 14.98325 : y <= 0.105357102 ? (y - 0.073059361) / 2.3069815 : (10 ** ((y - 0.069886632) / 0.42889912) - 1) / 14.98325) * 0.9; },
    logc3: y => y > 5.367655 * 0.010591 + 0.092809 ? (10 ** ((y - 0.385537) / 0.247190) - 0.052272) / 5.555556 : (y - 0.092809) / 5.367655,
    logc4: y => { const a = (2 ** 18 - 16) / 117.45, b = (1023 - 95) / 1023, c = 95 / 1023, s = (7 * Math.LN2 * 2 ** (7 - 14 * c / b)) / (a * b), t = (2 ** (14 * (-c / b) + 6) - 64) / a; return y >= 0 ? (2 ** (14 * (y - c) / b + 6) - 64) / a : y * s + t; },
    vlog: y => y < 0.181 ? (y - 0.125) / 5.6 : 10 ** ((y - 0.598206) / 0.241514) - 0.00873,
    flog: y => y < 0.100537775223865 ? (y - 0.092864) / 8.735631 : 10 ** ((y - 0.790453) / 0.344676) / 0.555556 - 0.009468 / 0.555556,
    flog2: y => y < 0.100686685370811 ? (y - 0.092864) / 8.799461 : 10 ** ((y - 0.384316) / 0.245281) / 5.555556 - 0.064829 / 5.555556,
    nlog: y => y < 452 / 1023 ? (y / (650 / 1023)) ** 3 - 0.0075 : Math.exp((y - 619 / 1023) / (150 / 1023)),
    dlog: y => y <= 0.14 ? (y - 0.0929) / 6.025 : (10 ** (3.89616 * y - 2.27752) - 0.0108) / 0.9892,
    applelog: y => { const R0 = -0.05641088, c = 47.28711236, Pt = c * (0.01 - R0) ** 2; return y < Pt ? Math.sqrt(Math.max(y, 0) / c) + R0 : 2 ** ((y - 0.69336945) / 0.08550479) - 0.00964052; },
    bmdfilm5: y => y < 8.283605932402494 * 0.005 + 0.09246575342465753 ? (y - 0.09246575342465753) / 8.283605932402494 : Math.exp((y - 0.5300133392291939) / 0.08692876065491224) - 0.005494072432257808,
    log3g10: y => y < 0 ? y / 15.1927 - 0.01 : (10 ** (y / 0.224282) - 1) / 155.975327 - 0.01,
    hlg: y => (y <= 0.5 ? y * y / 3 : (Math.exp((y - 0.55991073) / 0.17883277) + 0.28466892) / 12) * 3.78,
  };
  const PROFILES = [
    ["slog2", "Sony S-Log2 / S-Gamut", "Sony", "slog2", "sgamut"], ["slog3cine", "Sony S-Log3 / S-Gamut3.Cine", "Sony", "slog3", "sgamut3cine"], ["slog3", "Sony S-Log3 / S-Gamut3", "Sony", "slog3", "sgamut"],
    ["clog", "Canon C-Log (original) / Cinema Gamut", "Canon", "clog", "cinemagamut"], ["clog709", "Canon C-Log (original) / BT.709", "Canon", "clog", "rec709"],
    ["clog2", "Canon C-Log2 / Cinema Gamut", "Canon", "clog2", "cinemagamut"], ["clog3", "Canon C-Log3 / Cinema Gamut", "Canon", "clog3", "cinemagamut"],
    ["logc3", "ARRI LogC3 (EI 800) / AWG3", "ARRI", "logc3", "awg3"], ["logc4", "ARRI LogC4 / AWG4", "ARRI", "logc4", "awg4"],
    ["vlog", "Panasonic V-Log / V-Gamut", "Panasonic", "vlog", "vgamut"], ["flog", "Fujifilm F-Log / F-Gamut", "Fujifilm", "flog", "rec2020"], ["flog2", "Fujifilm F-Log2 / F-Gamut", "Fujifilm", "flog2", "rec2020"],
    ["nlog", "Nikon N-Log / BT.2020", "Nikon", "nlog", "rec2020"], ["dlog", "DJI D-Log / D-Gamut", "DJI", "dlog", "dgamut"], ["applelog", "Apple Log (iPhone) / BT.2020", "Apple", "applelog", "rec2020"],
    ["bmdfilm5", "Blackmagic Film Gen 5 / BMD WG", "Blackmagic", "bmdfilm5", "bmdwg5"], ["log3g10", "RED Log3G10 / REDWideGamutRGB", "RED", "log3g10", "redwg"],
    ["hlg", "HLG / BT.2020 (phones, consumer)", "Various", "hlg", "rec2020"], ["rec709", "Rec.709 (no log, standard video)", "Any", null, "rec709"],
  ].map(([id, label, maker, curve, gamut]) => ({ id, label, maker, curve, gamut }));
  const tone = x => { x = Math.max(x, 0) * 0.6; const y = (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14); return Math.pow(Math.min(1, Math.max(0, y)), 1 / 2.4); };
  const mcache = {};
  function toDisplay(rgb, id) {
    const p = PROFILES.find(q => q.id === id); if (!p || !p.curve) return rgb.map(v => Math.min(1, Math.max(0, v)));
    const M = mcache[p.gamut] || (mcache[p.gamut] = to709(p.gamut)), f = C[p.curve], l = rgb.map(f);
    return M.map(r => tone(r[0] * l[0] + r[1] * l[1] + r[2] * l[2]));
  }
  // camera-native scene linear (no gamut change), used for white balance in the camera's own space
  function decode(rgb, id) { const p = PROFILES.find(q => q.id === id); if (!p || !p.curve) return rgb.map(v => Math.pow(Math.min(1, Math.max(0, v)), 2.4)); return rgb.map(C[p.curve]); }
  // code value of a scene-linear value (bisection on the published decode curve); and code values per stop at mid-grey
  function encode(x, id) { const p = PROFILES.find(q => q.id === id), f = C[p.curve]; let lo = -0.2, hi = 1.2; for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (f(m) < x) lo = m; else hi = m; } return (lo + hi) / 2; }
  const slopes = {};
  function stopSlope(id) { if (slopes[id] == null) slopes[id] = encode(0.36, id) - encode(0.18, id); return slopes[id]; }
  function lutFor(id, N = 33, after = null) {
    const out = new Float32Array(N * N * N * 3); let o = 0;
    for (let b = 0; b < N; b++) for (let g = 0; g < N; g++) for (let r = 0; r < N; r++) {
      let v = toDisplay([r / (N - 1), g / (N - 1), b / (N - 1)], id); if (after) v = after(v);
      out[o++] = v[0]; out[o++] = v[1]; out[o++] = v[2];
    }
    return out;
  }
  return { PROFILES, toDisplay, lutFor, decode, encode, stopSlope };
})();
if (typeof module !== "undefined") module.exports = FSLLog;
