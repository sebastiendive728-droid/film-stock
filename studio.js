// Film Stock Lab Studio: a deterministic, code-only image pipeline (no AI).
// Photo -> Camera optics -> Lens technique -> Film stock -> Darkroom process -> Colour -> Grain -> Pixel -> Scanner -> Frame
{
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const cl = v => v < 0 ? 0 : v > 1 ? 1 : v;
const LW = [0.2126, 0.7152, 0.0722];
const CAMS = FSLCams.CAMERAS;
CAMS.find(c => c.id === "brownie").film = "fomapan-400";
function rng(seed) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
const toHex = c => "#" + c.map(v => Math.round(cl(v) * 255).toString(16).padStart(2, "0")).join("");

// ================================================================ image basics (Float32 RGB)
const IMG = (w, h) => ({ w, h, d: new Float32Array(w * h * 3) });
const clone = im => ({ w: im.w, h: im.h, d: im.d.slice() });
function fromCanvas(cv) {
  const id = cv.getContext("2d").getImageData(0, 0, cv.width, cv.height), im = IMG(cv.width, cv.height);
  for (let i = 0, j = 0; i < id.data.length; i += 4, j += 3) { im.d[j] = id.data[i] / 255; im.d[j + 1] = id.data[i + 1] / 255; im.d[j + 2] = id.data[i + 2] / 255; }
  return im;
}
function toCanvas(im, cv = document.createElement("canvas")) {
  cv.width = im.w; cv.height = im.h; const ctx = cv.getContext("2d"), id = ctx.createImageData(im.w, im.h);
  for (let i = 0, j = 0; j < im.d.length; i += 4, j += 3) { id.data[i] = im.d[j] * 255; id.data[i + 1] = im.d[j + 1] * 255; id.data[i + 2] = im.d[j + 2] * 255; id.data[i + 3] = 255; }
  ctx.putImageData(id, 0, 0); return cv;
}
function bil(im, x, y, c) {
  x = x < 0 ? 0 : x > im.w - 1.001 ? im.w - 1.001 : x; y = y < 0 ? 0 : y > im.h - 1.001 ? im.h - 1.001 : y;
  const x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0, w = im.w, d = im.d, i = (y0 * w + x0) * 3 + c;
  const a = d[i] + (d[i + 3] - d[i]) * fx, b = d[i + w * 3] + (d[i + w * 3 + 3] - d[i + w * 3]) * fx;
  return a + (b - a) * fy;
}
function region(src, x0, y0, cw, ch, ow, oh) {
  const o = IMG(ow, oh), sx = cw / ow, sy = ch / oh;
  for (let y = 0, p = 0; y < oh; y++) for (let x = 0; x < ow; x++, p += 3) {
    const X = x0 + (x + .5) * sx - .5, Y = y0 + (y + .5) * sy - .5;
    o.d[p] = bil(src, X, Y, 0); o.d[p + 1] = bil(src, X, Y, 1); o.d[p + 2] = bil(src, X, Y, 2);
  }
  return o;
}
function crop(src, aspect, maxLong = 900) {
  let cw = src.w, ch = cw / aspect; if (ch > src.h) { ch = src.h; cw = ch * aspect; }
  const s = Math.min(1, maxLong / Math.max(cw, ch)), ow = Math.round(cw * s), oh = Math.round(ch * s);
  return region(src, (src.w - cw) / 2, (src.h - ch) / 2, cw, ch, ow, oh);
}
function blur(im, r) {
  r = Math.max(1, Math.round(r)); const { w, h } = im; let a = im.d.slice(), t = new Float32Array(a.length);
  for (let pass = 0; pass < 2; pass++) {
    for (let y = 0; y < h; y++) for (let c = 0; c < 3; c++) {
      let s = 0; for (let x = -r; x <= r; x++) s += a[(y * w + Math.min(w - 1, Math.max(0, x))) * 3 + c];
      for (let x = 0; x < w; x++) { t[(y * w + x) * 3 + c] = s / (2 * r + 1); s += a[(y * w + Math.min(w - 1, x + r + 1)) * 3 + c] - a[(y * w + Math.max(0, x - r)) * 3 + c]; }
    }
    for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) {
      let s = 0; for (let y = -r; y <= r; y++) s += t[(Math.min(h - 1, Math.max(0, y)) * w + x) * 3 + c];
      for (let y = 0; y < h; y++) { a[(y * w + x) * 3 + c] = s / (2 * r + 1); s += t[(Math.min(h - 1, y + r + 1) * w + x) * 3 + c] - t[(Math.max(0, y - r) * w + x) * 3 + c]; }
    }
  }
  return { w, h, d: a };
}
function hblur(im, r, chans = [0, 1, 2]) { r = Math.max(1, Math.round(r));
  const { w, h } = im, d = im.d, o = d.slice();
  for (let y = 0; y < h; y++) for (const c of chans) { let s = 0; for (let x = -r; x <= r; x++) s += d[(y * w + Math.min(w - 1, Math.max(0, x))) * 3 + c];
    for (let x = 0; x < w; x++) { o[(y * w + x) * 3 + c] = s / (2 * r + 1); s += d[(y * w + Math.min(w - 1, x + r + 1)) * 3 + c] - d[(y * w + Math.max(0, x - r)) * 3 + c]; } }
  return { w, h, d: o };
}
const each = (im, f) => { const d = im.d, w = im.w; for (let p = 0, i = 0; i < d.length; i += 3, p++) f(d, i, p % w, (p / w) | 0); return im; };
function lutApply(im, lut, N, mix = 1) {
  const s = N - 1, N2 = N * N;
  return each(im, (d, i) => {
    const fr = cl(d[i]) * s, fg = cl(d[i + 1]) * s, fb = cl(d[i + 2]) * s;
    const r0 = Math.min(fr | 0, N - 2), g0 = Math.min(fg | 0, N - 2), b0 = Math.min(fb | 0, N - 2), dr = fr - r0, dg = fg - g0, db = fb - b0, base = (b0 * N2 + g0 * N + r0) * 3;
    for (let c = 0; c < 3; c++) {
      const i0 = base + c, i1 = i0 + 3, i2 = i0 + N * 3, i3 = i2 + 3, i4 = i0 + N2 * 3, i5 = i4 + 3, i6 = i4 + N * 3, i7 = i6 + 3;
      const a = lut[i0] + (lut[i1] - lut[i0]) * dr, b = lut[i2] + (lut[i3] - lut[i2]) * dr, e = lut[i4] + (lut[i5] - lut[i4]) * dr, f = lut[i6] + (lut[i7] - lut[i6]) * dr;
      const g = a + (b - a) * dg, k = e + (f - e) * dg, v = g + (k - g) * db;
      d[i + c] = cl(d[i + c] + (v - d[i + c]) * mix);
    }
  });
}
const lutCache = new Map();
function lutFor(key, p, N = 25) { if (!lutCache.has(key)) lutCache.set(key, FSL.buildLUT(p, N)); return lutCache.get(key); }
const lum = (d, i) => d[i] * LW[0] + d[i + 1] * LW[1] + d[i + 2] * LW[2];
function vignette(im, amt, power = 2.2) {
  if (!amt) return im; const cx = im.w / 2, cy = im.h / 2, R = Math.hypot(cx, cy);
  return each(im, (d, i, x, y) => { const r = Math.hypot(x - cx, y - cy) / R, v = 1 - amt * Math.pow(r, power) * 1.15; const k = Math.max(0, v); d[i] *= k; d[i + 1] *= k; d[i + 2] *= k; });
}
function mixImg(a, b, maskFn) { return each(a, (d, i, x, y) => { const m = maskFn(x, y); d[i] += (b.d[i] - d[i]) * m; d[i + 1] += (b.d[i + 1] - d[i + 1]) * m; d[i + 2] += (b.d[i + 2] - d[i + 2]) * m; }); }
function edgeSoft(im, amt) {
  if (!amt) return im; const b = blur(im, 2 + amt * 6), cx = im.w / 2, cy = im.h / 2, R = Math.hypot(cx, cy);
  return mixImg(im, b, (x, y) => cl((Math.hypot(x - cx, y - cy) / R - 0.25) * 1.6) * amt);
}
function barrel(im, k) {
  if (!k) return im; const o = IMG(im.w, im.h), cx = im.w / 2, cy = im.h / 2, R = Math.hypot(cx, cy), sc = 1 / (1 + k * 0.5);
  for (let y = 0, p = 0; y < im.h; y++) for (let x = 0; x < im.w; x++, p += 3) {
    const dx = (x - cx) / R, dy = (y - cy) / R, r2 = dx * dx + dy * dy, f = (1 + k * r2) * sc;
    const X = cx + dx * f * R, Y = cy + dy * f * R;
    for (let c = 0; c < 3; c++) o.d[p + c] = bil(im, X, Y, c);
  }
  return o;
}
function chroma(im, amt) {
  if (!amt) return im; const o = IMG(im.w, im.h), cx = im.w / 2, cy = im.h / 2, s = amt * 0.008;
  for (let y = 0, p = 0; y < im.h; y++) for (let x = 0; x < im.w; x++, p += 3) {
    o.d[p] = bil(im, cx + (x - cx) * (1 + s), cy + (y - cy) * (1 + s), 0); o.d[p + 1] = im.d[p + 1]; o.d[p + 2] = bil(im, cx + (x - cx) * (1 - s), cy + (y - cy) * (1 - s), 2);
  }
  return o;
}
function leaks(im, amt, R) {
  if (!amt) return im; const blobs = Array.from({ length: 2 + (R() * 2 | 0) }, () => {
    const side = R() < .5 ? 0 : 1; return { x: side ? im.w * (0.9 + R() * .2) : im.w * (-0.1 + R() * .2), y: im.h * R(), r: im.w * (0.25 + R() * 0.35), c: [[1, .35, .05], [1, .15, .1], [1, .7, .2], [.9, .2, .45]][R() * 4 | 0] };
  });
  return each(im, (d, i, x, y) => { for (const b of blobs) { const t = Math.max(0, 1 - Math.hypot(x - b.x, y - b.y) / b.r) ** 2 * amt; for (let c = 0; c < 3; c++) d[i + c] = 1 - (1 - d[i + c]) * (1 - b.c[c] * t); } });
}
function circleMask(im) { const cx = im.w / 2, cy = im.h / 2, r = Math.min(cx, cy) * 0.98; return each(im, (d, i, x, y) => { const k = cl((r - Math.hypot(x - cx, y - cy)) / 2); d[i] *= k; d[i + 1] *= k; d[i + 2] *= k; }); }
function flash(im, amt) {
  if (!amt) return im; const cx = im.w / 2, cy = im.h * 0.48, R = Math.hypot(cx, cy);
  return each(im, (d, i, x, y) => { const r = Math.hypot(x - cx, y - cy) / R, k = (1 + amt * 0.55 * Math.max(0, 1 - r * 1.8)) * (1 - amt * 0.75 * cl(r * 1.4 - .25)); for (let c = 0; c < 3; c++) d[i + c] = cl(d[i + c] * k); });
}
function sharpen(im, amt) { const b = blur(im, 1); return each(im, (d, i) => { for (let c = 0; c < 3; c++) d[i + c] = cl(d[i + c] + (d[i + c] - b.d[i + c]) * amt); }); }

// ================================================================ STAGE 1: camera
window.FSLVidFmt = () => { const M = window.MediaRecorder; for (const [mime, type, ext] of [["video/mp4;codecs=avc1.640028", "video/mp4", "mp4"], ["video/mp4;codecs=avc1", "video/mp4", "mp4"], ["video/mp4", "video/mp4", "mp4"], ["video/webm;codecs=vp9", "video/webm", "webm"], ["video/webm", "video/webm", "webm"]]) if (M && M.isTypeSupported(mime)) return { mime, type, ext }; return { mime: "", type: "video/webm", ext: "webm" }; };
const vidFmt = () => window.FSLVidFmt();
let RES = 900; // long side of the working image (lowered while rendering video)
function cameraStage(src, cam, S) {
  let im;
  if (cam.special === "diptych") {
    const full = crop(src, 1.5, RES), hw = Math.round(full.w / 2) - 4, out = IMG(full.w, full.h);
    const L = region(src, src.w * 0.08, 0, src.h * 0.75, src.h, hw, full.h), Rr = region(src, src.w - src.h * 0.75 - src.w * 0.06, 0, src.h * 0.75, src.h, hw, full.h);
    for (let y = 0; y < full.h; y++) for (let x = 0; x < full.w; x++) { const p = (y * full.w + x) * 3; let s = null, q = 0;
      if (x < hw) { s = L; q = (y * hw + x) * 3; } else if (x >= full.w - hw) { s = Rr; q = (y * hw + (x - (full.w - hw))) * 3; }
      if (s) { out.d[p] = s.d[q]; out.d[p + 1] = s.d[q + 1]; out.d[p + 2] = s.d[q + 2]; } }
    im = out;
  } else im = crop(src, cam.aspect, RES);
  if (cam.digital) return digitalStage(im, cam, S);
  const o = cam.o, R = rng(S.seed);
  im = barrel(im, o.dist || 0);
  im = chroma(im, o.ca || 0);
  im = edgeSoft(im, o.soft || 0);
  if (o.sat) each(im, (d, i) => { const y = lum(d, i); for (let c = 0; c < 3; c++) d[i + c] = cl(y + (d[i + c] - y) * o.sat); });
  im = flash(im, o.flash || 0);
  im = vignette(im, o.vig || 0);
  im = leaks(im, (o.leak || 0) * 0.8, R);
  if (cam.special === "circle") circleMask(im);
  return im;
}

// ---------------------------------------------------------------- digital cameras & odd devices
const PAL_RECEIPT = ["#2e2c2a", "#f3efe6"];
function digitalStage(im, cam, S) {
  const o = cam.digital, R = rng(S.seed + 77), W = im.w, H = im.h;
  if (o.dist) im = barrel(im, o.dist);
  if (o.ir) each(im, (d, i) => { const y = cl(d[i] * .25 + d[i + 1] * .95 - d[i + 2] * .2); d[i] = y * .95; d[i + 1] = y; d[i + 2] = y * .92; });
  if (o.mono) each(im, (d, i) => { const y = lum(d, i); d[i] = cl(y * o.mono[0]); d[i + 1] = cl(y * o.mono[1]); d[i + 2] = cl(y * o.mono[2]); });
  if (o.wb) each(im, (d, i) => { d[i] = cl(d[i] * o.wb[0]); d[i + 1] = cl(d[i + 1] * o.wb[1]); d[i + 2] = cl(d[i + 2] * o.wb[2]); });
  if (o.hdr) { const b = blur(blur(im, 12), 12); each(im, (d, i) => { const yb = lum(b.d, i), k = 0.45 / Math.max(0.12, yb); const g = Math.pow(k, 0.45); for (let c = 0; c < 3; c++) d[i + c] = cl(d[i + c] * (0.55 + 0.45 * g)); }); }
  if (o.con && o.con !== 1) each(im, (d, i) => { for (let c = 0; c < 3; c++) d[i + c] = cl((d[i + c] - .45) * o.con + .45); });
  if (o.sat && o.sat !== 1) each(im, (d, i) => { const y = lum(d, i); for (let c = 0; c < 3; c++) d[i + c] = cl(y + (d[i + c] - y) * o.sat); });
  if (o.flash) { const cx = W / 2, cy = H / 2, Rm = Math.hypot(cx, cy); each(im, (d, i, x, y) => { const k = 1 + o.flash * 1.2 * Math.max(0, 1 - Math.hypot(x - cx, y - cy) / Rm * 1.6) - o.flash * .5 * cl(Math.hypot(x - cx, y - cy) / Rm); for (let c = 0; c < 3; c++) d[i + c] = cl(d[i + c] * k); }); }
  if (o.bloom) { const m = IMG(W, H); each(m, (d, i) => { const y = lum(im.d, i); const k = Math.max(0, y - .75) / .25; d[i] = d[i + 1] = d[i + 2] = k * k; }); const b = blur(blur(m, 6), 6); each(im, (d, i) => { const v = b.d[i] * o.bloom; d[i] = cl(d[i] + v); d[i + 1] = cl(d[i + 1] + v * .95); d[i + 2] = cl(d[i + 2] + v); }); }
  if (o.fringe) { const m = IMG(W, H); each(m, (d, i) => { const y = lum(im.d, i); d[i] = y > .82 ? 1 : 0; }); const b = blur(m, 2); each(im, (d, i) => { const ring = Math.max(0, b.d[i] - m.d[i]) * o.fringe; d[i] = cl(d[i] + ring * .55); d[i + 2] = cl(d[i + 2] + ring * .8); d[i + 1] = cl(d[i + 1] - ring * .2); }); }
  if (o.scan) { // flatbed: thin focus, black void behind, slit-scan warp
    const out = IMG(W, H), ph = R() * 6;
    for (let y = 0, p = 0; y < H; y++) { const sh = Math.sin(y / H * 9 + ph) * W * .025 + Math.sin(y / H * 31) * W * .006, st = 1 + Math.sin(y / H * 4 + ph) * .04;
      for (let x = 0; x < W; x++, p += 3) { const X = (x - W / 2) * st + W / 2 + sh; for (let c = 0; c < 3; c++) out.d[p + c] = bil(im, X, y, c); } }
    im = out; const b = blur(im, 5);
    each(im, (d, i, x, y) => { const yy = lum(d, i), near = cl((yy - .25) * 2.2), fall = Math.pow(near, 1.6); for (let c = 0; c < 3; c++) d[i + c] = cl((d[i + c] * near + b.d[i + c] * (1 - near)) * (.15 + .85 * fall) * (1.12 - .25 * (y / H))); });
  }
  // sensor / resolution
  if (o.res && o.res < Math.max(W, H)) {
    const s = o.res / Math.max(W, H), sw = Math.max(16, Math.round(W * s)), sh = Math.max(16, Math.round(H * s));
    let sm = region(im, 0, 0, W, H, sw, sh);
    if (o.palette === "gameboy") sm = quantize(sm, PAL.gameboy, "bayer", 1);
    if (o.palette === "receipt") { each(sm, (d, i) => { const y = cl((lum(d, i) - .5) * (o.con || 1.3) + .55); d[i] = d[i + 1] = d[i + 2] = y; }); sm = quantize(sm, PAL.mac, "atkinson", 1); each(sm, (d, i) => { const v = d[i] > .5 ? hex(PAL_RECEIPT[1]) : hex(PAL_RECEIPT[0]); d[i] = v[0]; d[i + 1] = v[1]; d[i + 2] = v[2]; }); }
    im = o.palette ? up(sm, W, H) : region(sm, 0, 0, sw, sh, W, H);
    if (o.palette === "receipt") { const f = rng(S.seed + 9); const streak = Array.from({ length: H }, () => f() < .04 ? .12 + f() * .15 : 0); each(im, (d, i, x, y) => { const lift = streak[y] + (f() - .5) * .03; for (let c = 0; c < 3; c++) d[i + c] = cl(d[i + c] + lift * (1 - d[i + c])); }); }
  } else if (o.palette === "gameboy") im = quantize(im, PAL.gameboy, "bayer", 1);
  if (o.soft) { const b = blur(im, 2); mixImg(im, b, () => o.soft); }
  if (o.bleed) { let b = hblur(im, 6, [0, 2]); each(im, (d, i) => { const y = lum(d, i), yb = lum(b.d, i); d[i] = cl(b.d[i] - yb + y); d[i + 2] = cl(b.d[i + 2] - yb + y); }); }
  if (o.jpeg) { const B = 8; for (let by = 0; by < H; by += B) for (let bx = 0; bx < W; bx += B) { let sr = 0, sg = 0, sb = 0, n = 0;
      for (let y = by; y < Math.min(H, by + B); y++) for (let x = bx; x < Math.min(W, bx + B); x++) { const i = (y * W + x) * 3; sr += im.d[i]; sg += im.d[i + 1]; sb += im.d[i + 2]; n++; }
      sr /= n; sg /= n; sb /= n; const yb = sr * LW[0] + sg * LW[1] + sb * LW[2];
      for (let y = by; y < Math.min(H, by + B); y++) for (let x = bx; x < Math.min(W, bx + B); x++) { const i = (y * W + x) * 3, yy = lum(im.d, i); im.d[i] = cl(im.d[i] + ((sr - yb + yy) - im.d[i]) * o.jpeg); im.d[i + 1] = cl(im.d[i + 1] + ((sg - yb + yy) - im.d[i + 1]) * o.jpeg); im.d[i + 2] = cl(im.d[i + 2] + ((sb - yb + yy) - im.d[i + 2]) * o.jpeg); } } }
  if (o.sharp) im = sharpen(im, o.sharp);
  if (o.noise) each(im, (d, i) => { const n = (R() + R() - 1) * o.noise, cn = (R() - .5) * o.noise * .8; d[i] = cl(d[i] + n + cn); d[i + 1] = cl(d[i + 1] + n); d[i + 2] = cl(d[i + 2] + n - cn); });
  if (o.clip) each(im, (d, i) => { for (let c = 0; c < 3; c++) if (d[i + c] > o.clip) d[i + c] = cl(o.clip + (d[i + c] - o.clip) * 4); });
  if (o.scanlines) each(im, (d, i, x, y) => { if (y % 3 === 0) for (let c = 0; c < 3; c++) d[i + c] *= 1 - o.scanlines; });
  if (o.interlace) each(im, (d, i, x, y) => { if (y % 2) for (let c = 0; c < 3; c++) d[i + c] *= .9; });
  im = vignette(im, cam.o.vig || 0);
  return im;
}
function drawOverlay(cv, cam, S) {
  const g = cv.getContext("2d"), W = cv.width, H = cv.height, f = Math.max(12, Math.round(H / 22)), d = new Date(2000 + (S.seed % 25), S.seed % 12, 1 + S.seed % 27, 9 + S.seed % 12, S.seed % 60);
  const pad = n => String(n).padStart(2, "0"), stamp = `${pad(d.getMonth() + 1)}/${pad(d.getDate())}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(S.seed % 60)}`;
  g.font = `700 ${f}px "JetBrains Mono", monospace`; g.textBaseline = "alphabetic";
  if (cam.overlay === "cctv") { g.fillStyle = "#fff"; g.shadowColor = "#000"; g.shadowBlur = 3; g.fillText("CAM 01", f, f * 1.6); g.fillText(stamp, W - g.measureText(stamp).width - f, H - f * .8); g.fillStyle = "#e22"; g.beginPath(); g.arc(W - f * 1.2, f * 1.1, f * .4, 0, 7); g.fill(); }
  if (cam.overlay === "rec") { g.fillStyle = "#fff"; g.shadowColor = "#000"; g.shadowBlur = 4; g.fillText("REC", W - f * 4, f * 1.6); g.fillStyle = "#f22"; g.beginPath(); g.arc(W - f * 4.7, f * 1.25, f * .38, 0, 7); g.fill(); g.fillStyle = "#fff"; g.fillText(stamp.slice(0, 10), f, H - f * 2.1); g.fillText(stamp.slice(11, 16), f, H - f * .8); }
  if (cam.overlay === "trail") { g.shadowBlur = 0; g.fillStyle = "#000"; g.fillRect(0, H - f * 1.6, W, f * 1.6); g.fillStyle = "#fff"; g.fillText(`TRAIL-01  ${(14 + S.seed % 15)}°C  ◐  ${stamp}`, f * .6, H - f * .45); }
  if (cam.overlay === "receipt") { const bar = f * 3.2, c = document.createElement("canvas"); c.width = W; c.height = H + bar * 2; const h = c.getContext("2d"); h.fillStyle = "#f3efe6"; h.fillRect(0, 0, c.width, c.height); h.drawImage(cv, 0, bar);
    h.fillStyle = "#2e2c2a"; h.font = `700 ${f}px "JetBrains Mono", monospace`; h.textAlign = "center"; h.fillText("*** FILM STOCK LAB ***", W / 2, bar * .6); h.font = `400 ${f * .8}px "JetBrains Mono", monospace`; h.fillText(stamp, W / 2, bar * .95);
    h.fillText("1 x PHOTO ............ £0.00", W / 2, H + bar * 1.45); h.fillText("THANK YOU", W / 2, H + bar * 1.9); for (let x = 0; x < W; x += f) { h.beginPath(); h.moveTo(x, c.height); h.lineTo(x + f / 2, c.height - f / 2); h.lineTo(x + f, c.height); h.fillStyle = "#e6e2da"; h.fill(); }
    cv.height = c.height; cv.getContext("2d").drawImage(c, 0, 0); }
  g.shadowBlur = 0; return cv;
}

// ================================================================ STAGE 2: lens techniques
const LENSES = [
  { id: "none", name: "Straight", d: "No trick" },
  { id: "tilt", name: "Tilt-shift miniature", d: "Toy-town blur band" },
  { id: "soft", name: "Soft focus glow", d: "Orton / Vaseline-on-filter" },
  { id: "swirl", name: "Swirly bokeh", d: "Helios 44-2 vortex" },
  { id: "petzval", name: "Petzval tunnel", d: "Sharp centre, spinning edges" },
  { id: "ca", name: "Chromatic fringe", d: "Cheap glass colour edges" },
  { id: "fisheye", name: "Fisheye", d: "Barrel distortion" },
  { id: "prism", name: "Prism FX", d: "Mirrored ghost" },
  { id: "kaleido", name: "Kaleidoscope", d: "6-way mirror" },
  { id: "leak", name: "Light leak", d: "Warm burns at the edges" },
  { id: "anamorphic", name: "Anamorphic streak", d: "Blue horizontal flares" },
  { id: "zoom", name: "Zoom burst", d: "Zoom during exposure" },
  { id: "motion", name: "Panning blur", d: "Sideways motion" },
  { id: "double", name: "Double exposure", d: "Blend a second frame" },
  { id: "freelens", name: "Freelensing", d: "Tilted plane + leak" },
  { id: "pinhole", name: "Pinhole softness", d: "No lens at all" },
];
function lensStage(im, S, second) {
  const a = S.lensAmt / 100, R = rng(S.seed + 7), cx = im.w / 2, cy = im.h / 2, Rm = Math.hypot(cx, cy);
  switch (S.lens) {
    case "tilt": { const b = blur(im, 3 + a * 9); mixImg(im, b, (x, y) => cl((Math.abs(y / im.h - 0.58) - 0.08) * 5)); each(im, (d, i) => { const y = lum(d, i); for (let c = 0; c < 3; c++) d[i + c] = cl(y + (d[i + c] - y) * (1 + 0.35 * a)); }); return im; }
    case "soft": { const b = blur(im, 4 + a * 10); return each(im, (d, i) => { for (let c = 0; c < 3; c++) { const s = 1 - (1 - d[i + c]) * (1 - b.d[i + c] * 0.85); d[i + c] = d[i + c] + (s - d[i + c]) * a * 0.8; } }); }
    case "swirl": case "petzval": {
      const o = IMG(im.w, im.h), taps = 7, k = (S.lens === "petzval" ? 0.12 : 0.07) * a;
      for (let y = 0, p = 0; y < im.h; y++) for (let x = 0; x < im.w; x++, p += 3) {
        const dx = x - cx, dy = y - cy, r = Math.hypot(dx, dy) / Rm, ang = Math.atan2(dy, dx), w = cl((r - (S.lens === "petzval" ? .3 : .2)) * 1.6), sp = k * w;
        let sr = 0, sg = 0, sb = 0;
        for (let t = 0; t < taps; t++) { const aa = ang + (t / (taps - 1) - .5) * sp, rr = Math.hypot(dx, dy), X = cx + Math.cos(aa) * rr, Y = cy + Math.sin(aa) * rr; sr += bil(im, X, Y, 0); sg += bil(im, X, Y, 1); sb += bil(im, X, Y, 2); }
        o.d[p] = sr / taps; o.d[p + 1] = sg / taps; o.d[p + 2] = sb / taps;
      }
      return vignette(o, S.lens === "petzval" ? 0.4 * a : 0.15 * a);
    }
    case "ca": return chroma(im, 1 + a * 4);
    case "fisheye": return vignette(barrel(im, 0.3 + a * 0.9), 0.2);
    case "prism": { const o = clone(im), sh = im.w * (0.08 + 0.12 * a); return each(o, (d, i, x, y) => { const X = im.w - 1 - x + sh; for (let c = 0; c < 3; c++) { const v = bil(im, X, y, c); d[i + c] = 1 - (1 - d[i + c]) * (1 - v * 0.45 * a * cl(x / im.w * 1.4)); } }); }
    case "kaleido": { const o = IMG(im.w, im.h), seg = Math.PI / 3, sc = 1 - 0.3 * a;
      for (let y = 0, p = 0; y < im.h; y++) for (let x = 0; x < im.w; x++, p += 3) { const dx = x - cx, dy = y - cy, r = Math.hypot(dx, dy) * sc; let t = Math.atan2(dy, dx); t = ((t % seg) + seg) % seg; if (t > seg / 2) t = seg - t;
        const X = cx + Math.cos(t) * r, Y = cy + Math.sin(t) * r; for (let c = 0; c < 3; c++) o.d[p + c] = bil(im, X, Y, c); } return o; }
    case "leak": return leaks(im, 0.6 + a * 0.6, R);
    case "anamorphic": { const m = IMG(im.w, im.h); each(m, (d, i) => { const y = lum(im.d, i); const v = Math.max(0, y - 0.7) / 0.3; d[i] = v * .35; d[i + 1] = v * .6; d[i + 2] = v; });
      let b = hblur(m, Math.round(im.w * 0.08)); b = hblur(b, Math.round(im.w * 0.08)); return each(im, (d, i) => { for (let c = 0; c < 3; c++) d[i + c] = cl(d[i + c] + b.d[i + c] * 4 * a); }); }
    case "zoom": { const o = IMG(im.w, im.h), taps = 9, k = 0.09 * a;
      for (let y = 0, p = 0; y < im.h; y++) for (let x = 0; x < im.w; x++, p += 3) { let sr = 0, sg = 0, sb = 0; for (let t = 0; t < taps; t++) { const f = 1 - k * t / taps, X = cx + (x - cx) * f, Y = cy + (y - cy) * f; sr += bil(im, X, Y, 0); sg += bil(im, X, Y, 1); sb += bil(im, X, Y, 2); } o.d[p] = sr / taps; o.d[p + 1] = sg / taps; o.d[p + 2] = sb / taps; } return o; }
    case "motion": { let b = hblur(im, 4 + a * 18); b = hblur(b, 4 + a * 18); return mixImg(im, b, (x, y) => 0.6 + 0.4 * a); }
    case "double": { if (!second) return im; const s2 = crop(second, im.w / im.h, Math.max(im.w, im.h)), sx = s2.w / im.w;
      return each(im, (d, i, x, y) => { const X = Math.min(s2.w - 1, x * sx | 0), Y = Math.min(s2.h - 1, y * sx | 0), q = (Y * s2.w + X) * 3; for (let c = 0; c < 3; c++) { const v = s2.d[q + c] * (0.55 + 0.4 * a); d[i + c] = 1 - (1 - d[i + c]) * (1 - v); } }); }
    case "freelens": { const b = blur(im, 4 + a * 8); mixImg(im, b, (x, y) => cl(Math.abs((x / im.w - 0.35) * 0.8 + (y / im.h - 0.5) * 0.6) * 3.2 - 0.25)); return leaks(im, 0.5 * a, R); }
    case "pinhole": return vignette(blur(im, 2 + a * 3), 0.7 * a + 0.2);
  }
  return im;
}

// ================================================================ STAGE 3: film + halation
function halation(im, amt, white) {
  if (!amt) return im; const qw = Math.ceil(im.w / 4), qh = Math.ceil(im.h / 4), m = IMG(qw, qh);
  each(m, (d, i, x, y) => { const q = (Math.min(im.h - 1, y * 4) * im.w + Math.min(im.w - 1, x * 4)) * 3, v = Math.max(im.d[q], im.d[q + 1], im.d[q + 2]) * .5 + lum(im.d, q) * .5, k = v * v * v * v; d[i] = d[i + 1] = d[i + 2] = k; });
  const b = blur(m, 3), t = white ? [1, 1, 1] : [1, .3, .08];
  return each(im, (d, i, x, y) => { const v = bil(b, x / 4, y / 4, 0) * amt * 1.3; for (let c = 0; c < 3; c++) d[i + c] = cl(d[i + c] + v * t[c]); });
}
function filmStage(im, S, stock) {
  if (S.noFilm && !S.useCustom) return S.hal ? halation(im, S.hal / 100, false) : im;
  const p = S.useCustom ? customParams(S.custom) : stock.p, key = S.useCustom ? "custom:" + JSON.stringify(S.custom) : stock.id;
  lutApply(im, lutFor(key, p), 25, S.mix / 100);
  // layered second film (combine mode): applied on top at its own strength
  if (S.stock2 && S.stock2 !== "none") { const s2 = stockById(S.stock2); if (s2) lutApply(im, lutFor(s2.id, s2.p), 25, S.mix2 / 100); }
  for (const xp of (S.extraP || [])) lutApply(im, lutFor("x:" + JSON.stringify(xp), xp), 25, 1);
  return halation(im, S.hal / 100, p.mode === "irbw");
}
function customParams(c) {
  const tint = (h, amt) => { const k = n => (n + h / 30) % 12, rgb = [0, 8, 4].map(n => .5 - .5 * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1))), m = (rgb[0] + rgb[1] + rgb[2]) / 3; return rgb.map(v => (v - m) * amt); };
  return { con: c.con / 100, sat: c.sat / 100, temp: c.temp / 100, tint: c.tint / 100, lift: c.fade / 400, roll: 1 - c.fade / 800, exp: c.exp / 100,
    sh: tint(c.shHue, c.shAmt / 700), hi: tint(c.hiHue, c.hiAmt / 700), ...(c.mono ? { mode: "bw", mono: [0.3, 0.59, 0.11] } : {}) };
}

// ================================================================ STAGE 4: darkroom / processes
const DEV = [
  { id: "standard", name: "Standard", d: "By the book", steps: ["Expose under the enlarger", "Developer · 1:00", "Stop bath · 0:30", "Fixer · 5:00", "Wash"] },
  { id: "push", name: "Push +2 stops", d: "More grain & contrast", p: { con: 1.28, lift: 0, roll: 1, sh: [0, 0, 0.01] }, grain: 0.25, steps: ["Expose", "Developer · 2:20 (pushed)", "Stop", "Fix", "Wash"] },
  { id: "pull", name: "Pull −1 stop", d: "Soft & low contrast", p: { con: 0.82, lift: 0.04, roll: 0.97 }, grain: -0.15, steps: ["Expose", "Developer · 0:45 (pulled)", "Stop", "Fix", "Wash"] },
  { id: "xpro", name: "Cross-process", d: "Slide film in C-41", p: { con: 1.4, sat: 1.35, temp: .1, tint: -.25, gam: [.95, .9, 1.15], sh: [-.02, 0, .06], hi: [.04, .05, -.06], lift: .03 }, liquid: "#3a6a2a", steps: ["Expose", "C-41 developer (wrong one!)", "Bleach", "Fix", "Wash"] },
  { id: "bleach", name: "Bleach bypass", d: "Silver left in", p: { con: 1.42, sat: .45, lift: .012 }, steps: ["Expose", "Developer", "Skip the bleach", "Fix", "Wash"] },
  { id: "stand", name: "Stand development", d: "Edge acutance, glow", p: { con: .9, lift: .02 }, sharp: 1.4, steps: ["Expose", "Rodinal 1:100 · 60 min, no agitation", "Stop", "Fix", "Wash"] },
  { id: "caffenol", name: "Caffenol (coffee)", d: "Instant coffee + vitamin C", p: { mode: "gmap", gmap: [[0, .07, .05, .02], [.5, .44, .37, .26], [1, .92, .87, .72]], con: 1.05 }, stain: .35, liquid: "#3b2414", steps: ["Expose", "Caffenol-C · 12 min", "Water stop", "Fix", "Wash"] },
  { id: "cyanotype", name: "Cyanotype", d: "Prussian blue sun print", p: { mode: "gmap", gmap: [[0, .01, .1, .28], [.5, .12, .35, .62], [1, .95, .97, .98]], con: 1.1 }, edge: "brush", sun: true, tray: "#cfe3ef", liquid: "#86b6d6", steps: ["UV sun exposure · 10 min", "Water wash: yellow turns blue", "Hydrogen peroxide dip", "Dry"] },
  { id: "platinum", name: "Platinum / palladium", d: "Warm, deep, archival", p: { mode: "gmap", gmap: [[0, .1, .08, .07], [.5, .53, .48, .42], [1, .96, .93, .86]], con: .92 }, paper: .5, edge: "brush", sun: true, tray: "#e8e2d2", liquid: "#c9c2a8", steps: ["UV exposure · 6 min", "Potassium oxalate developer", "EDTA clearing", "Wash"] },
  { id: "lith", name: "Lith print", d: "Peachy highlights, inky shadows", p: { mode: "gmap", gmap: [[0, .02, .01, .01], [.35, .22, .1, .06], [.7, .86, .66, .52], [1, .99, .94, .88]], con: 1.5 }, grain: 0.35, steps: ["Overexpose 3 stops", "Lith developer · watch for 'snatch point'", "Stop!", "Fix", "Wash"] },
  { id: "vandyke", name: "Van Dyke brown", d: "Iron-silver chocolate", p: { mode: "gmap", gmap: [[0, .12, .06, .03], [.5, .48, .3, .18], [1, .95, .9, .8]], con: 1.05 }, edge: "brush", sun: true, tray: "#e8dccb", liquid: "#a07c56", steps: ["UV exposure", "Water wash", "Hypo fix", "Wash"] },
  { id: "salt", name: "Salt print", d: "1840s Talbot paper", p: { mode: "gmap", gmap: [[0, .2, .1, .07], [.5, .6, .42, .32], [1, .95, .88, .78]], con: .85 }, paper: .8, sun: true, tray: "#e8dccb", liquid: "#c2a888", steps: ["Sun exposure · 20 min", "Salt water wash", "Gold toner", "Fix", "Wash"] },
  { id: "tintype", name: "Tintype (wet plate)", d: "Collodion on black metal", pre: "ortho", p: { mode: "gmap", gmap: [[0, .04, .04, .03], [.5, .36, .35, .3], [1, .86, .85, .78]], con: 1.15 }, plate: 1, liquid: "#555", steps: ["Coat plate with collodion", "Silver bath · 3 min", "Expose (wet!)", "Iron developer", "Fix in KCN", "Varnish"] },
  { id: "dag", name: "Daguerreotype", d: "Mirror-silver plate, 1839", pre: "ortho", p: { mode: "gmap", gmap: [[0, .12, .14, .18], [.5, .52, .54, .58], [1, .93, .93, .95]], con: 1.05 }, plate: 2, liquid: "#888", steps: ["Iodine-fume the silver plate", "Expose", "Mercury vapour develop", "Gild", "Seal under glass"] },
  { id: "lift", name: "Polaroid emulsion lift", d: "Floated onto watercolour paper", p: { con: .88, sat: .8, lift: .06, roll: .95, temp: .1 }, ripple: 1, liquid: "#6f8fa0", steps: ["Soak print in hot water", "Peel the emulsion", "Float onto paper", "Dry"] },
  { id: "gum", name: "Gum bichromate", d: "Layered pigment print", p: { mode: "gmap", gmap: [[0, .12, .08, .16], [.35, .38, .22, .3], [.7, .78, .62, .5], [1, .96, .93, .86]], con: 1.05 }, paper: .9, edge: "brush", sun: true, tray: "#e8dccb", liquid: "#b07a6a", steps: ["Coat paper with gum + pigment + dichromate", "UV exposure", "Float face-down in water", "Repeat with a second colour", "Dry"] },
  { id: "anthotype", name: "Anthotype", d: "Printed with berry juice", p: { mode: "gmap", gmap: [[0, .38, .12, .32], [.5, .72, .48, .62], [1, .98, .94, .95]], con: .9 }, paper: .7, sun: true, tray: "#f0e2ea", liquid: "#8a2b5a", steps: ["Crush berries, coat paper", "Sun exposure · 3 days", "Done (no fixing!)"] },
  { id: "bromoil", name: "Bromoil", d: "Bleached, then inked by brush", p: { mode: "gmap", gmap: [[0, .1, .07, .05], [.5, .45, .36, .28], [1, .93, .88, .78]], con: 1.2 }, stain: .25, paper: 1, ripple: 1, steps: ["Bleach the print", "Tan the gelatine", "Brush on oil ink", "Dry"] },
  { id: "kallitype", name: "Kallitype", d: "Cool iron-silver", p: { mode: "gmap", gmap: [[0, .06, .05, .06], [.5, .42, .38, .36], [1, .95, .94, .9]], con: 1.05 }, paper: .6, sun: true, tray: "#e4e0d8", liquid: "#6a6050", steps: ["UV exposure", "Borax developer", "Clear", "Fix", "Wash"] },
  { id: "mordancage", name: "Mordançage", d: "Lifted, veiled blacks", p: { con: 1.25, sat: .5, lift: .05, gam: [1, 1.05, 1.1] }, ripple: 1, stain: .5, steps: ["Bleach in mordançage bath", "Wash", "Lift the black veils", "Re-develop", "Dry"] },
  { id: "reticulation", name: "Reticulation", d: "Cracked, crazed emulsion", p: { con: 1.2, lift: .02 }, grain: .55, sharp: 1.2, steps: ["Develop warm", "Ice-cold stop bath (shock!)", "Fix", "Wash"] },
  { id: "sabattier", name: "Sabattier flash", d: "Lights flashed mid-development", p: { mode: "gmap", gmap: [[0, .04, .04, .06], [.4, .5, .46, .5], [.7, .8, .78, .76], [.86, .55, .52, .58], [1, .4, .38, .45]], con: 1.05 }, steps: ["Develop halfway", "Flash the room lights", "Finish developing", "Fix", "Wash"] },
  { id: "redscale-dev", name: "Redscale", d: "Shot through the film base", p: { mat: [[0.85, 0.55, -0.4], [0.15, 0.6, 0.25], [-0.05, 0.25, 0.8]], gam: [0.85, 1.1, 1.9], con: 1.2, sat: 1.3 }, grain: .3, steps: ["Re-spool film backwards", "Expose through the base", "C-41", "Wash"] },
  { id: "overdev", name: "Over-developed", d: "Dense, contrasty, saturated", p: { con: 1.5, sat: 1.3, roll: 1 }, grain: .2, steps: ["Expose", "Developer · double time", "Stop", "Fix", "Wash"] },
  { id: "expired", name: "Exhausted chemistry", d: "Stains, fog and drift", p: { con: .85, sat: .8, tint: .2, lift: .1, roll: .9 }, stain: .8, steps: ["Expose", "Old developer", "Stop", "Fix (tired)", "Wash"] },
];
function devStage(im, S) {
  const dv = DEV.find(x => x.id === S.dev); if (!dv || dv.id === "standard") return im;
  const R = rng(S.seed + 11);
  if (dv.pre === "ortho") each(im, (d, i) => { const y = cl(d[i] * -0.05 + d[i + 1] * 0.55 + d[i + 2] * 0.5); d[i] = d[i + 1] = d[i + 2] = y; });
  if (dv.p) lutApply(im, lutFor("dev:" + dv.id, dv.p), 25, 1);
  if (dv.sharp) sharpen(im, dv.sharp);
  if (dv.ripple) { const o = IMG(im.w, im.h); for (let y = 0, p = 0; y < im.h; y++) for (let x = 0; x < im.w; x++, p += 3) { const X = x + Math.sin(y / 23 + Math.sin(x / 71) * 2) * 6, Y = y + Math.sin(x / 31) * 5; for (let c = 0; c < 3; c++) o.d[p + c] = bil(im, X, Y, c); } im = o; }
  if (dv.stain) { const n = 5 + (R() * 5 | 0), bl = Array.from({ length: n }, () => ({ x: R() * im.w, y: R() * im.h, r: im.w * (0.05 + R() * 0.18), c: [[.85, .6, .3], [.7, .3, .55], [.4, .7, .7]][R() * 3 | 0] }));
    each(im, (d, i, x, y) => { for (const b of bl) { const t = Math.max(0, 1 - Math.hypot(x - b.x, y - b.y) / b.r); if (t > 0) { const k = t * t * dv.stain * 0.5; for (let c = 0; c < 3; c++) d[i + c] = d[i + c] * (1 - k) + d[i + c] * b.c[c] * k; } } }); }
  if (dv.paper) { const f = rng(S.seed + 3); each(im, (d, i) => { const n = (f() - .5) * .05 * dv.paper; for (let c = 0; c < 3; c++) d[i + c] = cl(d[i + c] + n); }); }
  if (dv.plate) { const cx = im.w / 2, cy = im.h / 2, Rm = Math.hypot(cx, cy), pr = rng(S.seed + 5), specks = Array.from({ length: 60 }, () => [pr() * im.w, pr() * im.h, 1 + pr() * 3]);
    each(im, (d, i, x, y) => { const r = Math.hypot(x - cx, y - cy) / Rm; let k = 1 - cl((r - .45) * 1.6) * .85; if (dv.plate === 2) k *= 1 + .12 * Math.sin(x / im.w * 6 + y / im.h * 3); for (let c = 0; c < 3; c++) d[i + c] = cl(d[i + c] * k); });
    for (const [sx, sy, sr] of specks) for (let y = Math.max(0, sy - sr | 0); y < Math.min(im.h, sy + sr + 1); y++) for (let x = Math.max(0, sx - sr | 0); x < Math.min(im.w, sx + sr + 1); x++) if (Math.hypot(x - sx, y - sy) < sr) { const i = (y * im.w + x) * 3; im.d[i] = im.d[i + 1] = im.d[i + 2] = dv.plate === 2 ? .9 : .05; } }
  return im;
}

// ================================================================ STAGE 5: colour shifts & colourways
const COLORS = [
  { id: "none", name: "As shot" }, { id: "hue", name: "Hue rotate", d: "Use the slider" }, { id: "swap", name: "Channel swap", d: "Re-wire RGB" },
  { id: "psyche", name: "Psychedelic", d: "Hue cycles with brightness" }, { id: "thermal", name: "Thermal camera", d: "Iron palette" },
  { id: "infra", name: "False-colour IR", d: "Aerochrome channel shift" }, { id: "invert", name: "Negative", d: "Un-inverted film" },
  { id: "solar", name: "Solarize", d: "Sabattier effect" }, { id: "poster", name: "Posterize", d: "Screen-print bands" },
  { id: "duo", name: "My colourway", d: "Gradient map from your colours" }, { id: "split", name: "Split tone", d: "Shadows → colour 1, highlights → colour 3" },
  { id: "chaos", name: "Chaos", d: "Random wild shift (seeded)" },
  { id: "sepia", name: "Sepia tone", d: "Classic brown toner" }, { id: "gold", name: "Gold tone", d: "Blue-black gold toner" }, { id: "selenium", name: "Selenium tone", d: "Purple-brown shadows" },
  { id: "rainbow", name: "Rainbow map", d: "Brightness → spectrum" }, { id: "nightvis", name: "Night vision", d: "Green phosphor tube" }, { id: "xray", name: "X-ray", d: "Inverted blue glow" },
  { id: "pinkir", name: "Pink infrared", d: "Greens swap to pink" }, { id: "bluehour", name: "Blue hour", d: "Cold dusk wash" }, { id: "goldenhr", name: "Golden hour", d: "Warm sunset wash" },
  { id: "popart", name: "Pop art 4-tone", d: "Flat bold inks" }, { id: "neonedge", name: "Neon glow", d: "Bright parts glow in colour" }, { id: "mono-red", name: "Red filter B&W", d: "Dark skies, bright skin" },
];
const COLORWAYS = [
  ["Sunset Riso", "#1b0f3b", "#ff4f6d", "#ffd29b"], ["Miami Vice", "#0b1d3a", "#ff3ea5", "#3ef0ff"], ["Matrix", "#000800", "#0f7a2a", "#b6ff9e"],
  ["Cyanotype", "#0a1f4a", "#2f6fae", "#f4f8ff"], ["Blood Moon", "#120000", "#a3000d", "#ffd0a8"], ["Vaporwave", "#2b1055", "#7597de", "#ff9bd2"],
  ["Golden hour", "#2a0f05", "#d4762b", "#fff1c9"], ["Arctic", "#0a1a24", "#6aa9c9", "#f2fbff"], ["Toxic", "#100018", "#7a0fb5", "#c7ff3a"],
];
function gmapFromHex(cols) { const n = cols.length; return cols.map((h, k) => [k / (n - 1), ...hex(h)]); }
function colorStage(im, S) {
  const m = S.color, a = S.colorAmt / 100;
  if (m === "none") return im;
  const orig = a < 1 ? clone(im) : null;
  const rot = (d, i, deg) => { const y = .299 * d[i] + .587 * d[i + 1] + .114 * d[i + 2], I = .596 * d[i] - .274 * d[i + 1] - .322 * d[i + 2], Q = .211 * d[i] - .523 * d[i + 1] + .312 * d[i + 2], c = Math.cos(deg * Math.PI / 180), s = Math.sin(deg * Math.PI / 180), I2 = I * c - Q * s, Q2 = I * s + Q * c;
    d[i] = cl(y + .956 * I2 + .621 * Q2); d[i + 1] = cl(y - .272 * I2 - .647 * Q2); d[i + 2] = cl(y - 1.106 * I2 + 1.703 * Q2); };
  const map = (stops) => { const lut = FSL.buildLUT({ mode: "gmap", gmap: stops }, 17); lutApply(im, lut, 17, 1); };
  switch (m) {
    case "hue": each(im, (d, i) => rot(d, i, S.hue)); break;
    case "swap": { const o = { rgb: [0, 1, 2], rbg: [0, 2, 1], grb: [1, 0, 2], gbr: [1, 2, 0], brg: [2, 0, 1], bgr: [2, 1, 0] }[S.swap] || [0, 1, 2]; each(im, (d, i) => { const v = [d[i], d[i + 1], d[i + 2]]; d[i] = v[o[0]]; d[i + 1] = v[o[1]]; d[i + 2] = v[o[2]]; }); break; }
    case "psyche": each(im, (d, i) => rot(d, i, lum(d, i) * 720 + S.hue)); each(im, (d, i) => { const y = lum(d, i); for (let c = 0; c < 3; c++) d[i + c] = cl(y + (d[i + c] - y) * 1.8); }); break;
    case "thermal": map([[0, 0, 0, .05], [.25, .3, 0, .55], [.5, .85, .1, .3], [.75, 1, .6, 0], [1, 1, 1, .85]]); break;
    case "infra": lutApply(im, lutFor("infra", { mode: "aero", aero: { r: .1401, g: .9177, b: -.5277, mix: 1 }, sat: 1.15, con: 1.1 }), 25, 1); break;
    case "invert": each(im, (d, i) => { d[i] = 1 - d[i] * .85 - .05; d[i + 1] = 1 - d[i + 1] * .9 - .12; d[i + 2] = 1 - d[i + 2] * .95 - .3; for (let c = 0; c < 3; c++) d[i + c] = cl(d[i + c]); }); break;
    case "solar": each(im, (d, i) => { for (let c = 0; c < 3; c++) { const v = d[i + c]; d[i + c] = v < .55 ? v : (1 - v) * 1.2; } }); break;
    case "poster": { const L = 4; each(im, (d, i) => { for (let c = 0; c < 3; c++) d[i + c] = Math.round(d[i + c] * L) / L; }); break; }
    case "duo": map(gmapFromHex(S.cw)); break;
    case "split": { const sh = hex(S.cw[0]), hi = hex(S.cw[2]); each(im, (d, i) => { const y = lum(d, i); for (let c = 0; c < 3; c++) { const t = y < .5 ? sh[c] : hi[c], k = Math.abs(y - .5) * 1.2; d[i + c] = cl(d[i + c] * (1 - k * .6) + t * y * k * 1.1 + (y < .5 ? t * .08 : 0)); } }); break; }
    case "sepia": map([[0, .08, .05, .03], [.5, .55, .42, .3], [1, .98, .93, .84]]); break;
    case "gold": map([[0, .02, .04, .1], [.5, .42, .44, .5], [1, .97, .95, .9]]); break;
    case "selenium": map([[0, .1, .03, .08], [.4, .36, .26, .3], [1, .96, .94, .92]]); break;
    case "rainbow": map([[0, .1, 0, .3], [.2, .1, .2, 1], [.4, 0, .85, .6], [.6, .95, .95, .1], [.8, 1, .5, 0], [1, 1, .1, .2]]); break;
    case "nightvis": map([[0, 0, .03, 0], [.5, .15, .7, .2], [1, .75, 1, .7]]); each(im, (d, i) => { const n = (Math.random() - .5) * .08; for (let c = 0; c < 3; c++) d[i + c] = cl(d[i + c] + n); }); break;
    case "xray": map([[0, .9, .97, 1], [.5, .3, .55, .8], [1, .02, .04, .12]]); break;
    case "pinkir": lutApply(im, lutFor("pinkir", { mat: [[0.1, 1.05, -0.15], [0.9, 0.1, 0.0], [-0.05, 0.25, 0.8]], con: 1.1, sat: 1.25 }), 25, 1); break;
    case "bluehour": lutApply(im, lutFor("bluehour", { gam: [1.3, 1.08, 0.82], con: 1.1, sat: 1.15, sh: [-0.02, 0, 0.06] }), 25, 1); break;
    case "goldenhr": lutApply(im, lutFor("goldenhr", { gam: [0.82, 0.95, 1.3], con: 1.08, sat: 1.2, hi: [0.06, 0.03, -0.04] }), 25, 1); break;
    case "popart": { const P = [[.08, .05, .2], [.95, .15, .45], [1, .85, .1], [.2, .75, .95]]; each(im, (d, i) => { const y = lum(d, i), k = Math.min(3, y * 4 | 0), p = P[[0, 1, 3, 2][k]]; d[i] = p[0]; d[i + 1] = p[1]; d[i + 2] = p[2]; }); break; }
    case "neonedge": { const m = IMG(im.w, im.h); each(m, (d, i) => { const y = lum(im.d, i); const k = Math.max(0, y - .6) / .4; for (let c = 0; c < 3; c++) d[i + c] = im.d[i + c] * k * 1.6; }); const b = blur(blur(m, 8), 8); each(im, (d, i) => { for (let c = 0; c < 3; c++) d[i + c] = cl(d[i + c] * .8 + b.d[i + c] * 1.2); }); break; }
    case "mono-red": each(im, (d, i) => { const y = cl(d[i] * .9 + d[i + 1] * .15 - d[i + 2] * .05); d[i] = d[i + 1] = d[i + 2] = y; }); break;
    case "chaos": { const R = rng(S.seed * 31 + 1), o = [0, 1, 2].sort(() => R() - .5), deg = R() * 360, stops = [[0, R() * .3, R() * .3, R() * .3], [.5, R(), R(), R()], [1, .7 + R() * .3, .7 + R() * .3, .7 + R() * .3]];
      each(im, (d, i) => { const v = [d[i], d[i + 1], d[i + 2]]; d[i] = v[o[0]]; d[i + 1] = v[o[1]]; d[i + 2] = v[o[2]]; rot(d, i, deg); }); const g = clone(im); map(stops); mixImg(im, g, () => .45); break; }
  }
  if (orig) mixImg(im, orig, () => 1 - a);
  return im;
}

// ================================================================ STAGE 6: grain
function grainStage(im, amt, mono, seed) {
  if (!amt) return im; const R = rng(seed + 99), coarse = IMG(Math.ceil(im.w / 2), Math.ceil(im.h / 2));
  for (let i = 0; i < coarse.d.length; i++) coarse.d[i] = R() + R() + R() - 1.5;
  // fine per-pixel grain plus a smoothly interpolated (never blocky) clump layer
  return each(im, (d, i, x, y) => { const y0 = lum(d, i), w = .35 + 2.6 * y0 * (1 - y0), f = (R() + R() + R() - 1.5), cx = x / 2 - .25, cy = y / 2 - .25, c0 = bil(coarse, cx, cy, 0);
    for (let c = 0; c < 3; c++) { const n = (mono ? (f * .55 + c0 * .45) : (f * .5 + bil(coarse, cx, cy, c) * .5)) * amt * .14 * w; d[i + c] = cl(d[i + c] + n); } });
}

// ================================================================ STAGE 7: pixel / retro
const PAL = {
  gameboy: ["#0f380f", "#306230", "#8bac0f", "#9bbc0f"],
  pico8: ["#000000", "#1d2b53", "#7e2553", "#008751", "#ab5236", "#5f574f", "#c2c3c7", "#fff1e8", "#ff004d", "#ffa300", "#ffec27", "#00e436", "#29adff", "#83769c", "#ff77a8", "#ffccaa"],
  c64: ["#000000", "#ffffff", "#880000", "#aaffee", "#cc44cc", "#00cc55", "#0000aa", "#eeee77", "#dd8855", "#664400", "#ff7777", "#333333", "#777777", "#aaff66", "#0088ff", "#bbbbbb"],
  cga: ["#000000", "#55ffff", "#ff55ff", "#ffffff"],
  nes: ["#7c7c7c", "#0000fc", "#0000bc", "#4428bc", "#940084", "#a80020", "#a81000", "#881400", "#503000", "#007800", "#006800", "#005800", "#004058", "#000000", "#bcbcbc", "#0078f8", "#0058f8", "#6844fc", "#d800cc", "#e40058", "#f83800", "#e45c10", "#ac7c00", "#00b800", "#00a800", "#00a844", "#008888", "#f8f8f8", "#3cbcfc", "#6888fc", "#9878f8", "#f878f8", "#f85898", "#f87858", "#fca044", "#f8b800", "#b8f818", "#58d854", "#58f898", "#00e8d8", "#787878", "#fcfcfc", "#a4e4fc", "#b8b8f8", "#d8b8f8", "#f8b8f8", "#f8a4c0", "#f0d0b0", "#fce0a8", "#f8d878", "#d8f878", "#b8f8b8", "#b8f8d8", "#00fcfc"],
  vboy: ["#000000", "#550000", "#a40000", "#ff1010"],
  mac: ["#000000", "#ffffff"],
  teletext: ["#000000", "#ff0000", "#00ff00", "#ffff00", "#0000ff", "#ff00ff", "#00ffff", "#ffffff"],
};
const PIXELS = [
  { id: "none", name: "Off" }, { id: "pixel", name: "Pixelate", d: "Big chunky pixels" }, { id: "gameboy", name: "Game Boy", d: "4 shades of pea green" },
  { id: "nes", name: "NES / 8-bit", d: "54-colour console palette" }, { id: "pico8", name: "PICO-8", d: "Fantasy console 16" }, { id: "c64", name: "Commodore 64", d: "1982 home computer" },
  { id: "cga", name: "CGA", d: "Cyan, magenta, white" }, { id: "vboy", name: "Virtual Boy", d: "Red on black" }, { id: "mac", name: "1-bit Mac", d: "Atkinson dither" },
  { id: "teletext", name: "Teletext", d: "8 broadcast colours" }, { id: "ascii", name: "ASCII art", d: "Rendered in characters" }, { id: "halftone", name: "Halftone", d: "Newspaper dots" },
  { id: "riso", name: "Risograph", d: "Pink + blue ink, misregistered" }, { id: "crt", name: "CRT monitor", d: "Scanlines & phosphor mask" }, { id: "vhs", name: "VHS tape", d: "Chroma bleed & tracking" },
  { id: "sort", name: "Pixel sort", d: "Glitch art sorting" }, { id: "glitch", name: "Datamosh glitch", d: "Shifted blocks & RGB split" },
];
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => v / 16 - .5);
function quantize(im, palHex, dither, strength) {
  const pal = palHex.map(hex), n = pal.length, spread = (n <= 2 ? .5 : n <= 4 ? .33 : n <= 16 ? .18 : .1) * strength;
  const nearest = (r, g, b) => { let bi = 0, bd = 1e9; for (let k = 0; k < n; k++) { const p = pal[k], dr = r - p[0], dg = g - p[1], db = b - p[2], dd = dr * dr * .3 + dg * dg * .59 + db * db * .11; if (dd < bd) { bd = dd; bi = k; } } return pal[bi]; };
  if (palHex === PAL.gameboy || palHex === PAL.vboy || palHex === PAL.mac) { // luminance palettes
    const L = pal.map(p => lum(p, 0)), order = L.map((v, i) => i).sort((a, b) => L[a] - L[b]);
    if (dither === "atkinson" || palHex === PAL.mac) { const y = new Float32Array(im.w * im.h); each(im, (d, i, x, yy) => y[yy * im.w + x] = lum(d, i));
      for (let yy = 0; yy < im.h; yy++) for (let x = 0; x < im.w; x++) { const k = yy * im.w + x, v = y[k], q = Math.round(cl(v) * (n - 1)) / (n - 1), e = (v - q) / 8; y[k] = q;
        for (const [dx, dy] of [[1, 0], [2, 0], [-1, 1], [0, 1], [1, 1], [0, 2]]) { const X = x + dx, Y = yy + dy; if (X >= 0 && X < im.w && Y < im.h) y[Y * im.w + X] += e; } }
      return each(im, (d, i, x, yy) => { const p = pal[order[Math.round(cl(y[yy * im.w + x]) * (n - 1))]]; d[i] = p[0]; d[i + 1] = p[1]; d[i + 2] = p[2]; }); }
    return each(im, (d, i, x, y) => { const t = dither === "none" ? 0 : BAYER[(y & 3) * 4 + (x & 3)] * spread * 1.4, k = Math.round(cl(lum(d, i) + t) * (n - 1)), p = pal[order[k]]; d[i] = p[0]; d[i + 1] = p[1]; d[i + 2] = p[2]; });
  }
  if (dither === "floyd" || dither === "atkinson") {
    const e = im.d;
    for (let y = 0; y < im.h; y++) for (let x = 0; x < im.w; x++) { const i = (y * im.w + x) * 3, p = nearest(e[i], e[i + 1], e[i + 2]);
      for (let c = 0; c < 3; c++) { const err = (e[i + c] - p[c]) * strength; e[i + c] = p[c];
        const add = (dx, dy, f) => { const X = x + dx, Y = y + dy; if (X >= 0 && X < im.w && Y < im.h) e[(Y * im.w + X) * 3 + c] += err * f; };
        if (dither === "floyd") { add(1, 0, 7 / 16); add(-1, 1, 3 / 16); add(0, 1, 5 / 16); add(1, 1, 1 / 16); } else { [[1, 0], [2, 0], [-1, 1], [0, 1], [1, 1], [0, 2]].forEach(([a, b]) => add(a, b, 1 / 8)); } } }
    return im;
  }
  return each(im, (d, i, x, y) => { const t = dither === "none" ? 0 : BAYER[(y & 3) * 4 + (x & 3)] * spread, p = nearest(d[i] + t, d[i + 1] + t, d[i + 2] + t); d[i] = p[0]; d[i + 1] = p[1]; d[i + 2] = p[2]; });
}
function down(im, px) { const w = Math.max(8, Math.round(im.w / px)), h = Math.max(8, Math.round(im.h / px)); return region(im, 0, 0, im.w, im.h, w, h); }
function up(small, w, h) { const o = IMG(w, h); for (let y = 0, p = 0; y < h; y++) for (let x = 0; x < w; x++, p += 3) { const q = ((Math.min(small.h - 1, y * small.h / h | 0)) * small.w + Math.min(small.w - 1, x * small.w / w | 0)) * 3; o.d[p] = small.d[q]; o.d[p + 1] = small.d[q + 1]; o.d[p + 2] = small.d[q + 2]; } return o; }
function pixelStage(im, S) {
  const m = S.pixel, px = S.px, R = rng(S.seed + 21);
  if (m === "none") return { im };
  if (PAL[m]) { const sm = quantize(down(im, px), PAL[m], m === "mac" ? "atkinson" : S.dither, 1); return { im: up(sm, im.w, im.h), grid: m === "gameboy" ? px : 0 }; }
  switch (m) {
    case "pixel": return { im: up(down(im, px * 1.5), im.w, im.h) };
    case "ascii": case "halftone": case "riso": return { im, post: m };
    case "crt": { const b = blur(im, 3); each(im, (d, i, x, y) => { const sl = (y % 3 === 2) ? .55 : 1, mk = [x % 3 === 0 ? 1.15 : .75, x % 3 === 1 ? 1.15 : .75, x % 3 === 2 ? 1.15 : .75]; for (let c = 0; c < 3; c++) d[i + c] = cl((d[i + c] * mk[c] * sl) + b.d[i + c] * .25); }); return { im: vignette(barrel(im, .12), .35) }; }
    case "vhs": {
      each(im, (d, i) => { const y = .299 * d[i] + .587 * d[i + 1] + .114 * d[i + 2], I = .596 * d[i] - .274 * d[i + 1] - .322 * d[i + 2], Q = .211 * d[i] - .523 * d[i + 1] + .312 * d[i + 2]; d[i] = y; d[i + 1] = I; d[i + 2] = Q; });
      let b = hblur(im, 7, [1, 2]); b = hblur(b, 7, [1, 2]); const band = im.h * (.2 + R() * .6), bh = im.h * .05;
      const o = IMG(im.w, im.h);
      for (let y = 0, p = 0; y < im.h; y++) { const jit = (Math.abs(y - band) < bh ? (R() - .5) * 30 : 0) + (R() < .02 ? (R() - .5) * 8 : 0);
        for (let x = 0; x < im.w; x++, p += 3) { const X = x + jit, Y = bil(b, X, y, 0), I = bil(b, X - 3, y, 1) * 1.3, Q = bil(b, X - 3, y, 2) * 1.3, n = (R() - .5) * .06;
          o.d[p] = cl(Y + .956 * I + .621 * Q + n); o.d[p + 1] = cl(Y - .272 * I - .647 * Q + n); o.d[p + 2] = cl(Y - 1.106 * I + 1.703 * Q + n);
          if (Math.abs(y - band) < 2) { o.d[p] = o.d[p + 1] = o.d[p + 2] = .9; } } }
      return { im: o, post: "vhs" };
    }
    case "sort": { const lo = .25 + (1 - S.px / 24) * .2, hi = .9, w = im.w, d = im.d;
      for (let y = 0; y < im.h; y++) { let x = 0; while (x < w) { while (x < w && !(lum(d, (y * w + x) * 3) > lo && lum(d, (y * w + x) * 3) < hi)) x++; const s = x; while (x < w && lum(d, (y * w + x) * 3) > lo && lum(d, (y * w + x) * 3) < hi) x++;
        if (x - s > 2) { const run = []; for (let k = s; k < x; k++) { const i = (y * w + k) * 3; run.push([d[i], d[i + 1], d[i + 2]]); } run.sort((a, b) => lum(a, 0) - lum(b, 0)); run.forEach((v, k) => { const i = (y * w + s + k) * 3; d[i] = v[0]; d[i + 1] = v[1]; d[i + 2] = v[2]; }); } } }
      return { im };
    }
    case "glitch": { const o = clone(im), blocks = 18 + (R() * 20 | 0);
      for (let b = 0; b < blocks; b++) { const y0 = R() * im.h | 0, bh = 4 + R() * im.h * .06 | 0, sh = (R() - .5) * im.w * .25 | 0, ch = R() * 3 | 0;
        for (let y = y0; y < Math.min(im.h, y0 + bh); y++) for (let x = 0; x < im.w; x++) { const X = ((x + sh) % im.w + im.w) % im.w, i = (y * im.w + x) * 3, j = (y * im.w + X) * 3; o.d[i] = im.d[j]; o.d[i + 1] = im.d[j + 1]; o.d[i + 2] = im.d[j + 2]; if (R() < .002) o.d[i + ch] = 1; } }
      const s = 6 + R() * 8 | 0; each(o, (d, i, x, y) => { d[i] = o.d[(y * im.w + Math.min(im.w - 1, x + s)) * 3]; }); return { im: o };
    }
  }
  return { im };
}

// ================================================================ STAGE 8: scanner
const SCANNERS = [
  { id: "none", name: "Straight digital", d: "No scanner character" },
  { id: "noritsu", name: "Noritsu HS-1800", d: "Warm, punchy lab scan", p: { con: 1.08, sat: 1.1, temp: .14, tint: .03 } },
  { id: "frontier", name: "Fuji Frontier SP3000", d: "Cool, minty shadows", p: { con: 1.05, sat: 1.05, temp: -.08, tint: -.08, sh: [-.01, .015, .01] } },
  { id: "flatbed", name: "Epson flatbed", d: "Soft, a bit flat", p: { con: .92, lift: .03, sat: .95 }, soft: 1 },
  { id: "drum", name: "Drum scan", d: "Wet-mounted, razor sharp", p: { con: 1.02 }, sharp: .8 },
  { id: "dslr", name: "Camera scan", d: "Neutral, shows the film edge", p: { con: 1 }, frame: "rebate" },
  { id: "minilab", name: "1998 minilab print", d: "Warm drugstore print", p: { con: 1.1, sat: 1.1, temp: .2, lift: .04, roll: .95 }, date: true },
];
function scanStage(im, S, negative) {
  const sc = SCANNERS.find(x => x.id === S.scanner) || SCANNERS[0], R = rng(S.seed + 41);
  if (sc.p && sc.id !== "none") lutApply(im, lutFor("scan:" + sc.id, sc.p), 25, 1);
  if (sc.soft) { const b = blur(im, 1); mixImg(im, b, () => .7); }
  if (sc.sharp) sharpen(im, sc.sharp);
  const dust = S.dirt ? S.dust / 100 : 0, col = negative ? 1 : 0;
  if (dust > 0) {
    const n = Math.round(dust * im.w * im.h / 4000);
    for (let k = 0; k < n; k++) { const x0 = R() * im.w, y0 = R() * im.h, r = .5 + R() * R() * 2.5; for (let y = Math.max(0, y0 - r - 1 | 0); y <= Math.min(im.h - 1, y0 + r + 1); y++) for (let x = Math.max(0, x0 - r - 1 | 0); x <= Math.min(im.w - 1, x0 + r + 1); x++) { const t = cl(r - Math.hypot(x - x0, y - y0) + .5); if (t > 0) { const i = (y * im.w + x) * 3; for (let c = 0; c < 3; c++) im.d[i + c] += (col - im.d[i + c]) * t * .9; } } }
    const hairs = Math.round(dust * 6);
    for (let k = 0; k < hairs; k++) { let x = R() * im.w, y = R() * im.h, a = R() * 6.28; const L = 20 + R() * 90; for (let s = 0; s < L; s++) { a += (R() - .5) * .25; x += Math.cos(a); y += Math.sin(a); const X = x | 0, Y = y | 0; if (X >= 0 && Y >= 0 && X < im.w && Y < im.h) { const i = (Y * im.w + X) * 3; for (let c = 0; c < 3; c++) im.d[i + c] += (col - im.d[i + c]) * .8; } } }
  }
  if (S.dirt && S.scratches) for (let k = 0; k < 3; k++) { const x0 = R() * im.w | 0; for (let y = 0; y < im.h; y++) { const x = x0 + Math.round(Math.sin(y / 90) * 2), i = (y * im.w + Math.min(im.w - 1, Math.max(0, x))) * 3; for (let c = 0; c < 3; c++) im.d[i + c] = cl(im.d[i + c] * .4 + (negative ? .6 : 0)); } }
  if (S.rings) { const cx = im.w * (.2 + R() * .6), cy = im.h * (.2 + R() * .6), rad = im.w * .18;
    each(im, (d, i, x, y) => { const r = Math.hypot(x - cx, y - cy); if (r < rad) { const f = 1 - r / rad, ph = r * r / 180; d[i] = cl(d[i] + Math.sin(ph) * .05 * f); d[i + 1] = cl(d[i + 1] + Math.sin(ph + 2) * .05 * f); d[i + 2] = cl(d[i + 2] + Math.sin(ph + 4) * .05 * f); } }); }
  return im;
}

// ================================================================ STAGE 9: presentation (frames, ascii, halftone...)
const FRAMES = [
  { id: "auto", name: "Auto (from camera)" }, { id: "none", name: "Full bleed" }, { id: "rebate", name: "35mm film edge" }, { id: "film120", name: "120 filed edge" },
  { id: "sprockets", name: "Sprockets in the picture" }, { id: "slide", name: "Slide mount" }, { id: "polaroid", name: "Polaroid" }, { id: "instax", name: "Instax" },
  { id: "contact", name: "Contact sheet" }, { id: "minilab", name: "4x6 drugstore print" }, { id: "print", name: "Darkroom print" }, { id: "super8", name: "Super 8 frame" },
];
function drawPost(im, post, S) {
  const base = toCanvas(im);
  if (!post || post === "vhs") { if (post === "vhs") { const g = base.getContext("2d"), f = Math.max(14, im.h / 20 | 0); g.font = `700 ${f}px "JetBrains Mono", monospace`; g.fillStyle = "#fff"; g.shadowColor = "#000"; g.shadowBlur = 4;
    g.fillText("PLAY ▶", f, f * 1.6); g.fillText("SP", im.w - f * 2.4, f * 1.6); g.fillText("JAN 01 1996", f, im.h - f * 2.2); g.fillText("12:00 AM", f, im.h - f * .9); } return base; }
  const c = document.createElement("canvas"); c.width = im.w; c.height = im.h; const g = c.getContext("2d");
  if (post === "ascii") {
    const cs = Math.max(6, S.px + 2), ramp = " .,:;i1tfLCG08@", cols = im.w / cs | 0, rows = im.h / (cs * 1.6) | 0, sm = region(im, 0, 0, im.w, im.h, cols, rows);
    g.fillStyle = "#050805"; g.fillRect(0, 0, im.w, im.h); g.font = `700 ${cs * 1.5}px "JetBrains Mono", monospace`; g.textBaseline = "top";
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) { const i = (y * cols + x) * 3, l = lum(sm.d, i); g.fillStyle = S.asciiColor ? toHex([sm.d[i], sm.d[i + 1], sm.d[i + 2]].map(v => Math.min(1, v * 1.3))) : `rgb(${80 + l * 175 | 0},${120 + l * 135 | 0},${80 + l * 100 | 0})`; g.fillText(ramp[Math.min(ramp.length - 1, l * ramp.length | 0)], x * cs, y * cs * 1.6); }
  } else if (post === "halftone") {
    const cs = Math.max(4, S.px + 2); g.fillStyle = "#f4efe4"; g.fillRect(0, 0, im.w, im.h); g.fillStyle = "#16120f";
    for (let y = cs / 2, r = 0; y < im.h; y += cs * .87, r++) for (let x = (r % 2) * cs / 2; x < im.w; x += cs) { const l = (bil(im, x, y, 0) * .3 + bil(im, x, y, 1) * .59 + bil(im, x, y, 2) * .11), rad = cs * .62 * Math.sqrt(1 - l); if (rad > .3) { g.beginPath(); g.arc(x, y, rad, 0, 6.283); g.fill(); } }
  } else if (post === "riso") {
    g.fillStyle = "#f6f0e4"; g.fillRect(0, 0, im.w, im.h); g.globalCompositeOperation = "multiply"; const cs = Math.max(3, S.px / 2 + 2), R = rng(S.seed + 5);
    const inks = [["#ff48b0", d => 1 - (d[0] * .2 + d[1] * .7 + d[2] * .1), 3, 2], ["#0078bf", d => 1 - (d[0] * .7 + d[1] * .2 + d[2] * .1), -2, -1]];
    for (const [col, f, ox, oy] of inks) { g.fillStyle = col; for (let y = 0, j = 0; y < im.h; y += cs, j++) for (let x = 0, k = 0; x < im.w; x += cs, k++) { const v = f([bil(im, x, y, 0), bil(im, x, y, 1), bil(im, x, y, 2)]); if (v * 1.1 > BAYER[(j & 3) * 4 + (k & 3)] + .5 + (R() - .5) * .08) g.fillRect(x + ox, y + oy, cs, cs); } }
    g.globalCompositeOperation = "source-over";
  }
  return c;
}
function frameCanvas(img, S, cam, stock, info) {
  let f = S.frame === "auto" ? (S.scanner === "dslr" ? "rebate" : S.scanner === "minilab" ? "minilab" : cam.frame) : S.frame;
  const dv = DEV.find(x => x.id === S.dev);
  if (S.frame === "auto" && dv && dv.edge) f = "brushprint";
  if (S.frame === "auto" && dv && dv.plate) f = "plate";
  const w = img.width, h = img.height, label = (stock && !S.useCustom ? stock.name.replace(/\s*\(.*?\)/g, "").split(" / ")[0] : "CUSTOM STOCK").toUpperCase();
  let pad = [0, 0, 0, 0], bg = null; // top right bottom left
  const u = Math.min(w, h) / 20;
  switch (f) {
    case "rebate": pad = [u * 2.2, u * .5, u * 3.3, u * .5]; bg = "#0b0908"; break;
    case "sprockets": pad = [0, 0, 0, 0]; break;
    case "film120": pad = [u * 1.6, u * 1.2, u * 1.6, u * 1.2]; bg = "#0b0908"; break;
    case "slide": pad = [u * 3, u * 3, u * 3, u * 3]; bg = "#e9e6e1"; break;
    case "polaroid": pad = [u * 1.1, u * 1.1, u * 4.2, u * 1.1]; bg = "#f7f5ef"; break;
    case "instax": pad = [u * 1.2, u * 1, u * 3.6, u * 1]; bg = "#fbfbf8"; break;
    case "contact": pad = [u * 3, w * .3, u * 3, w * .3]; bg = "#f2efe8"; break;
    case "minilab": pad = [0, 0, 0, 0]; break;
    case "print": pad = [u * 2.2, u * 2.2, u * 2.2, u * 2.2]; bg = "#f4f1ea"; break;
    case "brushprint": pad = [u * 2.4, u * 2.4, u * 2.4, u * 2.4]; bg = "#f3efe4"; break;
    case "plate": pad = [u * 1.4, u * 1.4, u * 1.4, u * 1.4]; bg = "#1a1612"; break;
    case "super8": pad = [u * .9, u * 2.6, u * .9, u * 1.2]; bg = "#0b0908"; break;
  }
  const cv = document.createElement("canvas"); cv.width = Math.round(w + pad[1] + pad[3]); cv.height = Math.round(h + pad[0] + pad[2]);
  const g = cv.getContext("2d"), X = pad[3], Y = pad[0], R = rng(S.seed + 77);
  if (bg) { g.fillStyle = bg; g.fillRect(0, 0, cv.width, cv.height); }
  if (f === "slide") { g.fillStyle = "#d8d3cb"; g.fillRect(u * .6, u * .6, cv.width - u * 1.2, cv.height - u * 1.2); }
  if (f === "brushprint") { // irregular brushed emulsion edge
    g.save(); g.beginPath(); const j = () => (R() - .5) * u * .8; g.moveTo(X + j(), Y + j());
    for (let t = 0; t <= 1; t += .02) g.lineTo(X + w * t + j() * .4, Y + j()); for (let t = 0; t <= 1; t += .02) g.lineTo(X + w + j(), Y + h * t + j() * .4);
    for (let t = 1; t >= 0; t -= .02) g.lineTo(X + w * t + j() * .4, Y + h + j()); for (let t = 1; t >= 0; t -= .02) g.lineTo(X + j(), Y + h * t + j() * .4);
    g.closePath(); g.clip(); g.drawImage(img, X - u * .5, Y - u * .5, w + u, h + u); g.restore();
    g.globalAlpha = .35; g.fillStyle = "#000"; for (let k = 0; k < 40; k++) g.fillRect(X + R() * w, Y - u * .9 + R() * u * .4, u * (1 + R() * 3), 1.5); g.globalAlpha = 1;
  } else if (f === "plate") {
    g.save(); g.beginPath(); g.roundRect(X, Y, w, h, u * .8); g.clip(); g.drawImage(img, X, Y); g.restore();
    g.strokeStyle = "#3a2f22"; g.lineWidth = u * .4; g.beginPath(); g.roundRect(X - u * .2, Y - u * .2, w + u * .4, h + u * .4, u); g.stroke();
  } else if (f === "instax") { g.save(); g.beginPath(); g.roundRect(0, 0, cv.width, cv.height, u * .8); g.clip(); g.fillStyle = bg; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(img, X, Y); g.restore(); }
  else if (f === "slide") { g.save(); g.beginPath(); g.roundRect(X, Y, w, h, u * .7); g.clip(); g.drawImage(img, X, Y); g.restore(); }
  else g.drawImage(img, X, Y);
  // decorations
  g.textBaseline = "middle";
  if (f === "rebate" || f === "sprockets" || f === "super8") {
    const holeW = u * .9, holeH = u * 1.2, step = u * 1.85, top = f === "sprockets" ? u * .3 : (u * 2.2 - holeH) / 2, bot = f === "sprockets" ? cv.height - u * .3 - holeH : cv.height - pad[2] + (u * 2.2 - holeH) / 2;
    g.fillStyle = f === "sprockets" ? "rgba(10,8,6,.92)" : "#f2ede4";
    if (f === "super8") { for (let y = u; y < cv.height; y += u * 4.5) { g.beginPath(); g.roundRect(cv.width - pad[1] + u * .7, y, u * 1.1, u * 1.6, 3); g.fill(); } }
    else for (let x = step / 3; x < cv.width; x += step) { g.beginPath(); g.roundRect(x, top, holeW, holeH, 3); g.fill(); g.beginPath(); g.roundRect(x, bot, holeW, holeH, 3); g.fill(); }
    if (f !== "super8") { g.fillStyle = "#e8a04a"; g.font = `700 ${u * .62}px "JetBrains Mono", monospace`; const fr = 1 + (S.seed % 34);
      if (f === "sprockets") g.fillText(`${label}  ▸ ${fr}`, u * 1.2, u * 2.1); else { g.fillText(`${label}   ▸ ${fr}   ${fr}A`, u * 1.2, cv.height - u * .55); g.fillText(`▸ ${fr + 1}`, cv.width * .72, cv.height - u * .55); } }
  }
  if (f === "film120") { g.fillStyle = "#e8a04a"; g.font = `700 ${u * .6}px "JetBrains Mono", monospace`; g.fillText(`${label}   ${1 + (S.seed % 12)}`, u * 1.2, pad[0] / 2); g.fillStyle = "#0b0908"; for (const [x, y] of [[X + w * .3, Y - 2], [X + w * .7, Y - 2]]) { g.beginPath(); g.moveTo(x - u * .4, y); g.lineTo(x, y + u * .45); g.lineTo(x + u * .4, y); g.fill(); } }
  if (f === "slide") { g.fillStyle = "#6a655e"; g.font = `600 ${u * .7}px "Instrument Sans", sans-serif`; g.textAlign = "center"; g.fillText(`${label} · PROCESSED BY LAB · ${["JAN", "MAR", "JUN", "AUG", "OCT"][S.seed % 5]} ${70 + S.seed % 30}`, cv.width / 2, cv.height - u * 1.5); g.textAlign = "start"; }
  if (f === "polaroid" && S.caption) { g.fillStyle = "#223"; g.font = `${u * 1.3}px "Caveat", "Comic Sans MS", cursive`; g.fillText(S.caption, X + u * .5, cv.height - pad[2] / 2); }
  if (f === "contact") { // neighbours + grease pencil
    g.fillStyle = "#0b0908"; g.fillRect(0, u * 1.2, cv.width, cv.height - u * 2.4);
    g.globalAlpha = .55; g.drawImage(img, X - w - u * .6, Y); g.drawImage(img, X + w + u * .6, Y); g.globalAlpha = 1; g.drawImage(img, X, Y);
    g.strokeStyle = "#e3262a"; g.lineWidth = u * .25; g.lineCap = "round"; g.beginPath(); g.ellipse(cv.width / 2, cv.height / 2, w * .58, h * .62, -.04, 0.3, 6.4); g.stroke();
    g.fillStyle = "#e3262a"; g.font = `700 ${u * 1.1}px "Caveat", cursive`; g.fillText("✓ print this", X + w * .7, u * 2.2);
  }
  if (f === "print") { g.strokeStyle = "#0b0908"; g.lineWidth = u * .35; g.strokeRect(X - u * .15, Y - u * .15, w + u * .3, h + u * .3); g.fillStyle = "#8a847a"; g.font = `${u * .6}px "Caveat", cursive`; g.fillText(S.caption || cam.name + " · " + label.toLowerCase(), X, cv.height - pad[2] / 2); }
  if (S.date || (S.frame === "auto" && (cam.date || S.scanner === "minilab"))) { g.fillStyle = "#ff8a1f"; g.shadowColor = "#ff5a00"; g.shadowBlur = u * .3; g.font = `700 ${u * 1.05}px "JetBrains Mono", monospace`; g.textAlign = "right";
    g.fillText(`'${String(90 + S.seed % 10).slice(-2)}  ${1 + S.seed % 12}  ${1 + S.seed % 28}`, X + w - u * .8, Y + h - u * 1.1); g.textAlign = "start"; g.shadowBlur = 0; }
  return cv;
}

// ================================================================ multi-lens cameras → Live Photo
function viewFrame(im, vx, vy, zoom, depth) {
  const mx = Math.round(im.w * 0.05), my = Math.round(im.h * 0.05), ow = im.w - 2 * mx, oh = im.h - 2 * my, o = IMG(ow, oh), cx = im.w / 2, cy = im.h / 2;
  for (let y = 0, p = 0; y < oh; y++) for (let x = 0; x < ow; x++, p += 3) {
    const X0 = x + mx, Y0 = y + my, r = Math.min(1, Math.hypot((X0 - cx) / cx, (Y0 - cy) / cy)), d = 0.65 * (Y0 / im.h) + 0.35 * (1 - r), par = (d - 0.55) * depth;
    let X = X0 + vx * par * im.w * 0.03, Y = Y0 + vy * par * im.h * 0.03; X = cx + (X - cx) * (1 - zoom); Y = cy + (Y - cy) * (1 - zoom);
    o.d[p] = bil(im, X, Y, 0); o.d[p + 1] = bil(im, X, Y, 1); o.d[p + 2] = bil(im, X, Y, 2);
  }
  return o;
}
function multiViews(cam) {
  const { cols, rows, seq } = cam.multi, v = [];
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const k = j * cols + i;
    v.push({ vx: cols > 1 ? (i - (cols - 1) / 2) / ((cols - 1) / 2) : 0, vy: rows > 1 ? (j - (rows - 1) / 2) / ((rows - 1) / 2) * 0.6 : 0, zoom: seq ? k * 0.012 : 0 }); }
  return v;
}
function liveSequence(views, order, smooth) {
  const n = views.length, keys = order === "pingpong" ? [...Array(n).keys(), ...Array.from({ length: Math.max(0, n - 2) }, (_, i) => n - 2 - i)] : [...Array(n).keys()];
  if (!smooth) return keys.map(k => views[k]);
  const seqv = [];
  keys.forEach((k, i) => { const a = views[k], b = views[keys[(i + 1) % keys.length]]; seqv.push(a, a);
    for (const t of [1 / 3, 2 / 3]) { const e = t * t * (3 - 2 * t); seqv.push({ vx: a.vx + (b.vx - a.vx) * e, vy: a.vy + (b.vy - a.vy) * e, zoom: a.zoom + (b.zoom - a.zoom) * e }); } });
  return seqv;
}

// ================================================================ STATE
const DEFAULT = { cam: "canon-ae1", stock: "kodak-portra-400", mix: 100, grain: 30, hal: 8, useCustom: false, keepFilm: false, lens: "none", lensAmt: 60, dev: "standard", color: "none", colorAmt: 100, hue: 120, swap: "brg",
  cw: ["#1b0f3b", "#ff4f6d", "#ffd29b"], pixel: "none", px: 6, dither: "bayer", asciiColor: false, scanner: "noritsu", frame: "auto", dust: 35, dirt: false, scratches: true, rings: false, date: false, caption: "", seed: 7, src: "barn", second: "lake",
  multiOut: "live", liveSmooth: true, liveSpeed: 100, depth: 100, noFilm: false, stock2: "none", mix2: 60, extraP: [],
  devMix: false, devStack: [], colorMix: false, colorStack: [], lensMix: false, lensStack: [],
  custom: { exp: 0, con: 110, sat: 110, temp: 20, tint: 0, fade: 10, shHue: 200, shAmt: 30, hiHue: 35, hiAmt: 30, mono: false } };
const deep = o => JSON.parse(JSON.stringify(o));
let S = deep(DEFAULT);
try { const saved = JSON.parse(localStorage.getItem("fsl-studio") || "null"); if (saved) S = Object.assign(S, saved, { custom: Object.assign({}, S.custom, saved.custom || {}) }); } catch {}
let savedWays = []; try { savedWays = JSON.parse(localStorage.getItem("fsl-colorways") || "[]"); } catch {}
const persist = () => { try { localStorage.setItem("fsl-studio", JSON.stringify(Object.assign({}, S, { src: /^u\d/.test(S.src) ? "barn" : S.src, second: S.second === "upload2" ? "lake" : S.second }))); } catch {} };

let DATA = null, srcIm = null, secondIm = null, userIm2 = null;
const uploads = []; // {name, im, thumb}
const out = $("sOut"), overlay = $("sAnim");
let liveFrames = null, liveTimer = 0, livePaused = false, lastCanvas = null, comparing = false;
const SCENES = window.FSL_PHOTOS;

async function loadImg(src) { const bmp = src instanceof Blob ? await createImageBitmap(src) : await createImageBitmap(await (await fetch(src)).blob()); const s = Math.min(1, 1100 / Math.max(bmp.width, bmp.height)); const c = document.createElement("canvas"); c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s); c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height); return fromCanvas(c); }
const sceneCache = {};
async function getScene(name) { if (/^u\d+$/.test(name)) return (uploads[+name.slice(1)] || {}).im || null; if (name === "upload2") return userIm2; if (!sceneCache[name]) sceneCache[name] = await loadImg("photo_" + name + ".jpg"); return sceneCache[name]; }

// ================================================================ RENDER
function stockById(id) { return DATA.stocks.find(s => s.id === id) || DATA.stocks[0]; }
const camById = id => CAMS.find(c => c.id === id) || CAMS[0];
const isNegativeProcess = stock => /C-41|ECN|negative/i.test(stock.process);
function renderPipeline() {
  const cam = camById(S.cam), stock = stockById(S.stock);
  let im = cameraStage(srcIm, cam, S);
  for (const id of (S.lensMix && S.lensStack.length ? S.lensStack : [S.lens])) im = lensStage(im, Object.assign({}, S, { lens: id }), secondIm);
  im = filmStage(im, S, stock);
  const devs = S.devMix && S.devStack.length ? S.devStack : [S.dev];
  for (const id of devs) im = devStage(im, Object.assign({}, S, { dev: id }));
  for (const id of (S.colorMix && S.colorStack.length ? S.colorStack : [S.color])) im = colorStage(im, Object.assign({}, S, { color: id }));
  const dv = devs.map(id => DEV.find(x => x.id === id) || {}).reduce((a, d) => ({ grain: (a.grain || 0) + (d.grain || 0), pre: a.pre || d.pre }), {}), bw = ["bw", "irbw", "gmap"].includes(stock.p.mode) || (S.useCustom && S.custom.mono) || !!dv.pre;
  im = grainStage(im, cl(S.grain / 100 + (dv.grain || 0)), bw, S.seed);
  const px = pixelStage(im, S); im = px.im;
  im = scanStage(im, S, isNegativeProcess(stock));
  return { im, post: px.post, cam, stock };
}
function post2(im, post, cam) { const c = drawPost(im, post, S); return cam && cam.overlay ? drawOverlay(c, cam, S) : c; }
// ---- what the viewer shows: the final image, a split, the original, or both side by side (like the PowerGrade creator)
let viewMode = "final", splitAt = 0.5, rawKey = "", rawCv = null;
function rawCanvas() { const cam = camById(S.cam), k = S.src + "|" + cam.aspect + "|" + RES + "|" + (srcIm && srcIm.w); if (k !== rawKey || !rawCv) { rawKey = k; rawCv = toCanvas(crop(srcIm, cam.aspect, RES)); } return rawCv; }
function fitDraw(g, src, x, y, w, h) { const sc = Math.min(w / src.width, h / src.height), dw = src.width * sc, dh = src.height * sc; g.drawImage(src, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh); }
function show(cv) {
  lastCanvas = cv; if (comparing) return;
  const side = viewMode === "side", W = side ? cv.width * 2 + 12 : cv.width, H = cv.height;
  if (out.width !== W || out.height !== H) { out.width = W; out.height = H; }
  const g = out.getContext("2d");
  if (viewMode === "final") g.drawImage(cv, 0, 0);
  else { const raw = rawCanvas(); g.fillStyle = "#14110f"; g.fillRect(0, 0, W, H);
    if (viewMode === "before") fitDraw(g, raw, 0, 0, W, H);
    else if (side) { fitDraw(g, raw, 0, 0, cv.width, H); g.drawImage(cv, cv.width + 12, 0); }
    else { g.drawImage(cv, 0, 0); const sx = Math.round(W * splitAt); g.save(); g.beginPath(); g.rect(0, 0, sx, H); g.clip(); g.fillStyle = "#14110f"; g.fillRect(0, 0, sx, H); fitDraw(g, raw, 0, 0, W, H); g.restore(); g.fillStyle = "#fff"; g.fillRect(sx - 1, 0, 3, H); g.beginPath(); g.arc(sx, H / 2, 14, 0, 7); g.fill(); g.fillStyle = "#111"; g.font = "bold 14px system-ui"; g.textAlign = "center"; g.fillText("⇆", sx, H / 2 + 5); } }
  $("sStage").style.aspectRatio = out.width + "/" + out.height;
  $("sTagL").hidden = $("sTagR").hidden = !(viewMode === "split" || side); $("sTagOne").hidden = viewMode === "split" || side; $("sTagOne").textContent = viewMode === "before" ? "ORIGINAL" : "FINAL";
  drawMini(cv);
}
function drawMini(cv) { const m = $("sMini"); if (!m || !srcIm) return; const showRaw = viewMode !== "before", src = showRaw ? rawCanvas() : cv, s = Math.min(220 / src.width, 140 / src.height);
  m.width = Math.round(src.width * s); m.height = Math.round(src.height * s); m.getContext("2d").drawImage(src, 0, 0, m.width, m.height); $("sMiniLab").textContent = showRaw ? "Original" : "Final"; }
function setView(m) { viewMode = m; document.querySelectorAll("#sCmp [data-v]").forEach(b => b.setAttribute("aria-pressed", b.dataset.v === m)); if (lastCanvas) show(lastCanvas); }
let busy = false, again = false;
function render() {
  if (!srcIm || !DATA) return;
  if (busy) { again = true; return; }
  busy = true; $("sBusy").hidden = false;
  setTimeout(() => {
    try {
      const { im, post, cam, stock } = renderPipeline();
      stopLive();
      if (cam.multi) {
        const views = multiViews(cam), depth = (S.depth / 100) * (cam.multi.depth || 1);
        if (S.multiOut === "print") {
          const { cols, rows } = cam.multi, fr = views.map(v => post2(viewFrame(im, v.vx, v.vy, v.zoom, depth), post, cam)), fw = fr[0].width, fh = fr[0].height;
          const sc = Math.min(1, 1500 / (cols * fw)), gw = Math.round(fw * sc), gh = Math.round(fh * sc), gap = 6, sheet = document.createElement("canvas");
          sheet.width = cols * gw + (cols - 1) * gap; sheet.height = rows * gh + (rows - 1) * gap; const g = sheet.getContext("2d"); g.fillStyle = "#0b0908"; g.fillRect(0, 0, sheet.width, sheet.height);
          fr.forEach((c, k) => g.drawImage(c, (k % cols) * (gw + gap), Math.floor(k / cols) * (gh + gap), gw, gh));
          show(frameCanvas(sheet, S, cam, stock));
        } else {
          const seqv = liveSequence(views, cam.multi.order, S.liveSmooth);
          liveFrames = seqv.map(v => frameCanvas(post2(viewFrame(im, v.vx, v.vy, v.zoom, depth), post, cam), S, cam, stock));
          let i = 0; const tick = () => { if (!livePaused) show(liveFrames[i++ % liveFrames.length]); };
          tick(); liveTimer = setInterval(tick, (S.liveSmooth ? 75 : (cam.multi.seq ? 170 : 120)) * 100 / Math.max(20, S.liveSpeed));
        }
      } else show(frameCanvas(post2(im, post, cam), S, cam, stock));
      $("sStage").style.aspectRatio = out.width + "/" + out.height;
      $("sLive").hidden = !liveFrames; $("sRec").hidden = !liveFrames;
      updateChain(cam, stock);
      $("sMsg").textContent = "";
    } catch (e) { console.error(e); $("sMsg").textContent = "Something went wrong rendering that combination: " + e.message; }
    busy = false; $("sBusy").hidden = true; persist();
    if (again) { again = false; render(); }
  }, 16);
}
function stopLive() { clearInterval(liveTimer); liveFrames = null; }
let rT = 0; const req = () => { clearTimeout(rT); rT = setTimeout(render, 60); };

// ================================================================ HISTORY (undo / redo)
const hist = [], fut = []; let hT = 0;
const snap = () => JSON.stringify(Object.assign({}, S, { seed: S.seed }));
function commit() { const sn = snap(); if (hist[hist.length - 1] !== sn) { hist.push(sn); if (hist.length > 150) hist.shift(); fut.length = 0; } undoUI(); }
function changed() { dirtUI(); req(); clearTimeout(hT); hT = setTimeout(commit, 350); refreshMenus(); }
function restore(sn) { setTimeout(dirtUI, 0); const keepSrc = S.src; S = Object.assign(deep(DEFAULT), JSON.parse(sn)); if (/^u\d/.test(S.src) && !uploads[+S.src.slice(1)]) S.src = keepSrc; getScene(S.src).then(im => { if (im) srcIm = im; showTab(tab); refreshMenus(); markPhotos(); req(); }); undoUI(); }
function undo() { clearTimeout(hT); commit(); if (hist.length < 2) return; fut.push(hist.pop()); restore(hist[hist.length - 1]); toast("Undo"); }
function redo() { if (!fut.length) return; const sn = fut.pop(); hist.push(sn); restore(sn); toast("Redo"); }
function undoUI() { $("sUndo").disabled = hist.length < 2; $("sRedo").disabled = !fut.length; }
let toastT = 0; function toast(t) { const el = $("sToast"); el.textContent = t; el.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => el.hidden = true, 1400); }

// ================================================================ RECIPE CHAIN (what's applied, with one-click remove)
const STAGES = [
  ["camera", "Camera", () => camById(S.cam).name, () => S.cam !== DEFAULT.cam, () => { S.cam = DEFAULT.cam; }],
  ["film", "Film", () => (S.noFilm && !S.useCustom ? "None (digital)" : S.useCustom ? "My custom stock" : stockById(S.stock).name.split(" / ")[0]) + (S.stock2 !== "none" && stockById(S.stock2) ? " + " + stockById(S.stock2).name.split(" / ")[0] : ""), () => S.useCustom || S.noFilm || S.stock !== DEFAULT.stock || S.mix !== 100 || S.stock2 !== "none", () => { S.useCustom = false; S.noFilm = false; S.stock2 = "none"; S.stock = DEFAULT.stock; S.mix = 100; const st = stockById(S.stock); S.grain = Math.round(st.grain * 100); S.hal = Math.round(st.halation * 100); }],
  ["lens", "Lens", () => S.lensMix && S.lensStack.length ? S.lensStack.map(id => LENSES.find(l => l.id === id).name).join(" + ") : LENSES.find(l => l.id === S.lens).name, () => S.lens !== "none" || (S.lensMix && S.lensStack.length > 0), () => { S.lens = "none"; S.lensStack = []; S.lensMix = false; }],
  ["develop", "Develop", () => S.devMix && S.devStack.length ? S.devStack.map(id => DEV.find(d => d.id === id).name).join(" + ") : DEV.find(d => d.id === S.dev).name, () => S.dev !== "standard" || (S.devMix && S.devStack.length > 0), () => { S.dev = "standard"; S.devStack = []; S.devMix = false; }],
  ["colour", "Colour", () => S.colorMix && S.colorStack.length ? S.colorStack.map(id => COLORS.find(c => c.id === id).name).join(" + ") : COLORS.find(c => c.id === S.color).name, () => S.color !== "none" || (S.colorMix && S.colorStack.length > 0), () => { S.color = "none"; S.colorStack = []; S.colorMix = false; }],
  ["pixel", "Pixel", () => PIXELS.find(p => p.id === S.pixel).name, () => S.pixel !== "none", () => { S.pixel = "none"; }],
  ["scan", "Scan", () => SCANNERS.find(s => s.id === S.scanner).name, () => S.scanner !== DEFAULT.scanner || S.dirt || S.rings || S.date, () => { S.scanner = DEFAULT.scanner; S.dust = DEFAULT.dust; S.dirt = false; S.scratches = true; S.rings = S.date = false; }],
  ["scan", "Frame", () => FRAMES.find(f => f.id === S.frame).name, () => S.frame !== "auto", () => { S.frame = "auto"; }],
];
function updateChain() {
  $("sChain").innerHTML = STAGES.map(([t, n, val, on], i) => `<span class="link ${on() ? "on" : ""}"><button class="lk" data-open="${t}" title="Open the ${n} tab"><small>${n}</small>${esc(val())}</button>${on() ? `<button class="x" data-clear="${i}" aria-label="Remove ${n}: ${esc(val())}" title="Remove (back to default)">×</button>` : ""}</span>`).join('<i class="arrow">→</i>');
}
$("sChain").addEventListener("click", e => {
  const c = e.target.closest("[data-clear]"), o = e.target.closest("[data-open]");
  if (c) { const st = STAGES[+c.dataset.clear]; st[4](); showTab(tab); changed(); toast(st[1] + " removed"); }
  else if (o) { showTab(o.dataset.open); $("sPanel").scrollTop = 0; }
});

// ================================================================ UI: tabs
const tile = (group, o, cur) => `<button class="tile" data-g="${group}" data-v="${o.id}" aria-pressed="${o.id === cur}"><b>${esc(o.name)}</b>${o.d ? `<small>${esc(o.d)}</small>` : ""}</button>`;
const slider = (id, label, min, max, val, step = 1) => `<label class="sl" for="${id}"><span>${label}</span><input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${val}"><output>${val}</output></label>`;
const camLabel = c => c.multi ? `${c.multi.cols * c.multi.rows} lenses · live` : c.special === "diptych" ? "half-frame" : c.special === "circle" ? "circular" : c.aspect === 1 ? "square" : c.aspect > 2 ? "panoramic" : c.aspect < 1 ? "portrait" : c.aspect === 1.24 ? "6x7" : c.aspect === 1.33 ? "4:3" : c.aspect === 1.375 ? "8x11mm" : "3:2";
const clearBtn = (label) => `<button class="mini clr" data-clear-tab="1" title="Shortcut: X">${label}</button>`;
const MIXKEY = { lens: ["lensMix", "lensStack", "lens"], dev: ["devMix", "devStack", "dev"], color: ["colorMix", "colorStack", "color"] };
const mixBar = (g, label) => { const [mk, sk] = MIXKEY[g], list = g === "lens" ? LENSES : g === "dev" ? DEV : COLORS;
  return `<div class="mixbar ${S[mk] ? "on" : ""}"><label class="chk"><input type="checkbox" data-mixtoggle="${g}" ${S[mk] ? "checked" : ""}> Combine ${label} (stack up to 4, applied in order)</label>
    ${S[mk] ? `<div class="stack">${S[sk].length ? S[sk].map((id, i) => `<span class="chip">${i + 1}. ${esc(list.find(o => o.id === id).name)} <button class="x" data-unstack="${g}" data-v="${id}" aria-label="Remove">×</button></span>`).join("") : `<span class="note">Tap tiles to add them to the stack.</span>`}</div>` : ""}</div>`; };
const tileMix = (g, o) => { const [mk, sk, k] = MIXKEY[g]; const on = S[mk] ? S[sk].includes(o.id) : o.id === S[k]; const n = S[mk] ? S[sk].indexOf(o.id) + 1 : 0;
  return `<button class="tile" data-g="${g}" data-v="${o.id}" aria-pressed="${on}"><b>${n ? `<i class="num">${n}</i>` : ""}${esc(o.name)}</b>${o.d ? `<small>${esc(o.d)}</small>` : ""}</button>`; };
const TABS = {
  camera: () => { const c = camById(S.cam); return `<div class="row"><p class="hint" style="margin:0;flex:1">Each camera has its own format, optics and usual film.</p><label class="chk"><input type="checkbox" id="keepFilm" ${S.keepFilm ? "checked" : ""}> Keep my film when switching</label></div>
    <div class="tiles cams">${CAMS.map(c => `<button class="tile cam" data-g="cam" data-v="${c.id}" aria-pressed="${c.id === S.cam}"><svg viewBox="150 60 500 380" aria-hidden="true">${FSLCams.drawCamera(c)}</svg><b>${esc(c.name)}</b><small>${c.year < 1900 ? "Classic" : c.year} · ${camLabel(c)}</small></button>`).join("")}</div>
    <p class="camdesc" id="camDesc">${esc(c.desc)}</p>
    ${c.multi ? `<div class="livebox"><h4>Multi-lens output</h4><div class="row">${[["live", "Live Photo (cycles)"], ["print", "Print sheet"]].map(([k, n]) => `<button class="mini" data-mout="${k}" aria-pressed="${S.multiOut === k}">${n}</button>`).join("")}
      ${[[true, "Smooth motion"], [false, "Snap (classic wiggle)"]].map(([k, n]) => `<button class="mini" data-smooth="${k}" aria-pressed="${S.liveSmooth === k}">${n}</button>`).join("")}</div>
      ${slider("sLiveSpeed", "Speed", 30, 250, S.liveSpeed)}${slider("sDepth", "3D depth", 0, 250, S.depth)}<p class="hint">Tap the LIVE badge or press L to pause. Use Record live to save a video loop.</p></div>` : ""}`; },
  film: () => `${S.noFilm && !S.useCustom ? `<p class="hint" style="background:var(--yellow2);padding:6px 10px;border-radius:8px">Digital camera: no film. Pick a stock below to put a film look on top.</p>` : ""}<div class="row"><label class="fld" for="stockSel" style="flex:1">Film stock (${DATA.stocks.length})</label>${clearBtn("Back to Portra 400")}</div><select id="stockSel">${DATA.cats.map(([id, n]) => `<optgroup label="${esc(n)}">${DATA.stocks.filter(s => s.cat === id).map(s => `<option value="${s.id}" ${s.id === S.stock ? "selected" : ""}>${esc(s.name)}</option>`).join("")}</optgroup>`).join("")}</select>
    <div class="mixbar ${S.stock2 !== "none" ? "on" : ""}"><label class="fld" for="stock2Sel">Combine: layer a second film on top</label><select id="stock2Sel"><option value="none">No second film</option>${DATA.cats.map(([id, n]) => `<optgroup label="${esc(n)}">${DATA.stocks.filter(s => s.cat === id).map(s => `<option value="${s.id}" ${s.id === S.stock2 ? "selected" : ""}>${esc(s.name)}</option>`).join("")}</optgroup>`).join("")}</select>${S.stock2 !== "none" ? slider("sMix2", "Second film %", 0, 150, S.mix2) : ""}</div>
    <p class="hint" id="stockDesc">${esc(stockById(S.stock).desc)}</p>
    ${slider("sMix", "Strength (100+ boosts)", 0, 200, S.mix)}${slider("sGrain", "Grain", 0, 100, S.grain)}${slider("sHal", "Halation", 0, 100, S.hal)}
    <label class="chk"><input type="checkbox" id="useCustom" ${S.useCustom ? "checked" : ""}> Use my own stock from the Colour tab instead</label>
    <h4 class="fghead">Every film on your photo <span class="note">(tap one to load it, tap again to turn it off)</span></h4>
    <div class="row"><input id="fgQ" class="txt" type="search" placeholder="Search films" value="${esc(fgQ)}" style="flex:1" aria-label="Search films"><label class="btn blue small" for="sUp" title="Every preview is rebuilt from the photo you add">${"<svg class='i'><use href='#i-upload'/></svg>"} Preview on my photo</label></div>
    <div class="fgcats">${[["all", "All"], ...DATA.cats].filter(([id]) => id === "all" || DATA.stocks.some(s => s.cat === id)).map(([id, n]) => `<button class="mini" data-fgcat="${id}" aria-pressed="${fgCat === id}">${esc(n)}</button>`).join("")}</div>
    <div class="filmgrid" id="filmGrid">${DATA.stocks.filter(s => fgCat === "all" || s.cat === fgCat).map(s => `<button class="ftile" data-g="stock" data-v="${esc(s.id)}" data-name="${esc((s.name + " " + (s.tags || []).join(" ")).toLowerCase())}" aria-pressed="${s.id === S.stock && !S.noFilm && !S.useCustom}"><canvas width="120" height="80" data-fid="${esc(s.id)}"></canvas><span>${esc(s.name.split(" / ")[0])}</span></button>`).join("")}</div>`,
  lens: () => `<div class="row"><span class="hint" style="flex:1;margin:0">Pick one lens trick. "Straight" turns it off.</span>${clearBtn("Remove lens effect")}</div>${mixBar("lens", "lenses")}<div class="tiles">${LENSES.map(o => tileMix("lens", o)).join("")}</div>${slider("sLensAmt", "Strength", 0, 100, S.lensAmt)}
    <div class="row" ${S.lens === "double" ? "" : "hidden"} id="dblRow"><span class="fld">Second frame:</span>${SCENES.slice(0, 12).map(([n, l]) => `<button class="mini" data-second="${n}" aria-pressed="${S.second === n}">${esc(l)}</button>`).join("")}<label class="mini" for="up2">Upload…</label><input id="up2" type="file" accept="image/*" hidden></div>`,
  develop: () => `<div class="row"><span class="hint" style="flex:1;margin:0">Press <b>Darkroom</b> (D) to watch the print appear in the tray.</span>${clearBtn("Back to standard")}</div>${mixBar("dev", "processes")}<div class="tiles">${DEV.map(o => tileMix("dev", o)).join("")}</div>`,
  colour: () => `<div class="row"><span class="hint" style="flex:1;margin:0">Colour shifts sit on top of the film.</span>${clearBtn("Remove colour shift")}</div>${mixBar("color", "colour shifts")}<div class="tiles">${COLORS.map(o => tileMix("color", o)).join("")}</div>${slider("sColorAmt", "Mix", 0, 100, S.colorAmt)}${slider("sHue", "Hue", 0, 360, S.hue)}
    <div class="row"><span class="fld">Channel swap</span>${["rgb", "rbg", "grb", "gbr", "brg", "bgr"].map(k => `<button class="mini" data-swap="${k}" aria-pressed="${S.color === "swap" && S.swap === k}">${k.toUpperCase()}</button>`).join("")}</div>
    <h4>Colourways</h4><div class="row ways">${COLORWAYS.concat(savedWays).map((w, i) => `<button class="way" data-way="${i}" title="${esc(w[0])}"><i style="background:linear-gradient(90deg,${w[1]},${w[2]},${w[3]})"></i>${esc(w[0])}</button>`).join("")}</div>
    <div class="row"><input type="color" id="cw0" value="${S.cw[0]}" aria-label="Shadow colour"><input type="color" id="cw1" value="${S.cw[1]}" aria-label="Mid colour"><input type="color" id="cw2" value="${S.cw[2]}" aria-label="Highlight colour"><button class="mini" id="saveWay">Save colourway</button><button class="mini" id="chaosBtn">Roll chaos</button></div>
    <h4>Design your own film stock</h4><p class="hint">Uses the same engine as the stocks. Tick "use as film" to shoot with it, then download it as a .cube or build a PowerGrade from it.</p>
    ${slider("cExp", "Exposure", -100, 100, S.custom.exp)}${slider("cCon", "Contrast", 60, 160, S.custom.con)}${slider("cSat", "Saturation", 0, 180, S.custom.sat)}${slider("cTemp", "Warmth", -100, 100, S.custom.temp)}${slider("cTint", "Tint", -100, 100, S.custom.tint)}${slider("cFade", "Fade", 0, 60, S.custom.fade)}
    ${slider("cShHue", "Shadow hue", 0, 360, S.custom.shHue)}${slider("cShAmt", "Shadow tint", 0, 100, S.custom.shAmt)}${slider("cHiHue", "Highlight hue", 0, 360, S.custom.hiHue)}${slider("cHiAmt", "Highlight tint", 0, 100, S.custom.hiAmt)}
    <div class="row"><label class="chk"><input type="checkbox" id="cMono" ${S.custom.mono ? "checked" : ""}> Black & white</label><label class="chk"><input type="checkbox" id="useCustom2" ${S.useCustom ? "checked" : ""}> Use as film</label><button class="mini" id="dlCustom">Download .cube</button></div>`,
  pixel: () => `<div class="row"><span class="hint" style="flex:1;margin:0">Retro screens and print textures. "Off" removes them.</span>${clearBtn("Remove pixel effect")}</div><div class="tiles">${PIXELS.map(o => tile("pixel", o, S.pixel)).join("")}</div>${slider("sPx", "Pixel / cell size", 2, 24, S.px)}
    <div class="row"><span class="fld">Dither</span>${[["none", "None"], ["bayer", "Bayer"], ["floyd", "Floyd–Steinberg"], ["atkinson", "Atkinson"]].map(([k, n]) => `<button class="mini" data-dither="${k}" aria-pressed="${S.dither === k}">${n}</button>`).join("")}<label class="chk"><input type="checkbox" id="asciiColor" ${S.asciiColor ? "checked" : ""}> Colour ASCII</label></div>`,
  scan: () => `<div class="row"><span class="hint" style="flex:1;margin:0">How the film was digitised, and how it's presented.</span>${clearBtn("Reset scan & frame")}</div><div class="tiles">${SCANNERS.map(o => tile("scanner", o, S.scanner)).join("")}</div><h4>Frame</h4><div class="tiles small">${FRAMES.map(o => tile("frame", o, S.frame)).join("")}</div>
    <div class="dirtbox ${S.dirt ? "on" : ""}"><label class="chk big"><input type="checkbox" id="sDirtChk" ${S.dirt ? "checked" : ""}> <b>Dust &amp; scratches</b> <span class="note">${S.dirt ? "on" : "off: the scan is clean"}</span></label>${S.dirt ? slider("sDust", "Dust & hair", 0, 100, S.dust) + `<label class="chk"><input type="checkbox" id="sScr" ${S.scratches ? "checked" : ""}> Scratches</label>` : ""}</div><div class="row"><label class="chk"><input type="checkbox" id="sRings" ${S.rings ? "checked" : ""}> Newton rings</label><label class="chk"><input type="checkbox" id="sDate" ${S.date ? "checked" : ""}> Orange date stamp</label></div>
    <label class="fld" for="sCap">Handwritten caption (Polaroid / print frames)</label><input id="sCap" class="txt" maxlength="40" value="${esc(S.caption)}" placeholder="summer '97">`,
};
const TAB_ORDER = ["camera", "film", "lens", "develop", "colour", "pixel", "scan"];
const TAB_CLEAR = { camera: 0, film: 1, lens: 2, develop: 3, colour: 4, pixel: 5, scan: 6 };
let tab = "camera";
function showTab(t) {
  const prevTab = tab; tab = t; document.querySelectorAll("#sTabs button").forEach(b => b.setAttribute("aria-selected", b.dataset.tab === t));
  const same = t === prevTab && $("sPanel").innerHTML, keep = same ? [$("sPanel").scrollTop, $("sPanel").closest(".rack") ? $("sPanel").closest(".rack").scrollTop : 0, scrollY] : null;
  $("sPanel").innerHTML = TABS[t]();
  if (t === "film") filmGrid();
  if (keep) { $("sPanel").scrollTop = keep[0]; const r = $("sPanel").closest(".rack"); if (r) r.scrollTop = keep[1]; if (Math.abs(scrollY - keep[2]) > 2) scrollTo(0, keep[2]); }
}
// ---- film tab: every stock previewed on the current photo (yours, once you upload one)
let fgQ = "", fgCat = "all", fgFor = null, fgBase = null; const fgThumbs = new Map(), fgLuts = new Map();
const fgObs = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { fgObs.unobserve(e.target); fgDraw(e.target); } }), { rootMargin: "200px" });
function fgDraw(c) {
  if (fgFor !== srcIm) { fgFor = srcIm; fgThumbs.clear(); const k = toCanvas(crop(srcIm, 1.5, 120)); fgBase = k.getContext("2d").getImageData(0, 0, k.width, k.height); }
  const id = c.dataset.fid, st = DATA.stocks.find(x => x.id === id); if (!st || !fgBase) return;
  if (!fgThumbs.has(id)) { if (!fgLuts.has(id)) fgLuts.set(id, FSL.buildLUT(st.p, 17)); const o = new ImageData(fgBase.width, fgBase.height); FSL.applyLUT(fgBase.data, o.data, fgLuts.get(id), 17, 1); fgThumbs.set(id, o); }
  const o = fgThumbs.get(id); c.width = o.width; c.height = o.height; c.getContext("2d").putImageData(o, 0, 0);
}
function fgFilter() { const q = fgQ.trim().toLowerCase().split(/\s+/).filter(Boolean); document.querySelectorAll("#filmGrid .ftile").forEach(b => b.hidden = !q.every(w => b.dataset.name.includes(w))); }
function filmGrid() { if (!srcIm) return; fgFilter(); document.querySelectorAll("#filmGrid canvas").forEach(c => fgObs.observe(c)); const a = document.querySelector('#filmGrid [aria-pressed="true"]'); }
function syncOutputs() { document.querySelectorAll("#sPanel .sl").forEach(l => l.querySelector("output").textContent = l.querySelector("input").value); }
function clearTab() { const i = TAB_CLEAR[tab]; STAGES[i][4](); if (tab === "scan") STAGES[7][4](); showTab(tab); changed(); toast(STAGES[i][1] + " reset"); }
function applyTile(g, v) {
  if (g === "cam") pickCam(v);
  else if (g === "stock") { if (S.stock === v && !S.noFilm && !S.useCustom) { S.noFilm = true; toast("Film look off"); } else { S.stock = v; S.noFilm = false; S.useCustom = false; const st = stockById(v); S.grain = Math.round(st.grain * 100); S.hal = Math.round(st.halation * 100); } }
  else if (MIXKEY[g] && S[MIXKEY[g][0]]) { const sk = MIXKEY[g][1], none = { lens: "none", dev: "standard", color: "none" }[g];
    if (v === none) S[sk] = []; else if (S[sk].includes(v)) S[sk] = S[sk].filter(x => x !== v); else if (S[sk].length < 4) S[sk] = [...S[sk], v]; else toast("Stack is full (4)");
    if (g === "lens" && S[sk].includes("double")) S.lens = "double"; }
  else { const OFF = { lens: "none", color: "none", pixel: "none", dev: "standard", scanner: S[g] === DEFAULT.scanner ? "none" : DEFAULT.scanner, frame: "auto" };
    S[g] = S[g] === v && g in OFF ? OFF[g] : v; } // tap the active one again to turn it off
}
function isActive(g, v) { if (g === "cam") return S.cam === v; if (g === "stock") return S.stock === v && !S.noFilm && !S.useCustom;
  if (MIXKEY[g] && S[MIXKEY[g][0]]) return S[MIXKEY[g][1]].includes(v); return S[g] === v; }
function pickCam(v) {
  const c = camById(v); S.cam = v;
  if (c.digital && !S.keepFilm) { S.noFilm = true; S.grain = 0; S.hal = 0; S.stock2 = "none"; S.scanner = "none"; if (S.frame !== "auto") S.frame = "auto"; toast(`${c.name} · digital, no film`); }
  else if (!S.keepFilm && !S.useCustom) { S.noFilm = false; S.stock = c.film; const st = stockById(S.stock); S.grain = Math.round(st.grain * 100); S.hal = Math.round(st.halation * 100); toast(`${c.name} · loaded ${st.name.split(" / ")[0]}`); }
  FSLCams.SFX.blip();
}

$("sPanel").addEventListener("input", e => { if (e.target.id === "fgQ") { fgQ = e.target.value; fgFilter(); } });
$("sPanel").addEventListener("click", e => {
  const b = e.target.closest("button"); if (!b) return;
  if (b.dataset.fgcat) { fgCat = b.dataset.fgcat; showTab("film"); return; }
  if (b.dataset.clearTab) { clearTab(); return; }
  if (b.dataset.g) { applyTile(b.dataset.g, b.dataset.v); showTab(b.dataset.g === "cam" ? "camera" : tab); changed(); return; }
  if (b.dataset.unstack) { const sk = MIXKEY[b.dataset.unstack][1]; S[sk] = S[sk].filter(x => x !== b.dataset.v); showTab(tab); changed(); return; }
  if (b.dataset.mout) { S.multiOut = b.dataset.mout; showTab("camera"); changed(); }
  if (b.dataset.smooth) { S.liveSmooth = b.dataset.smooth === "true"; showTab("camera"); changed(); }
  if (b.dataset.swap) { S.swap = b.dataset.swap; S.color = "swap"; showTab("colour"); changed(); }
  if (b.dataset.dither) { S.dither = b.dataset.dither; showTab("pixel"); changed(); }
  if (b.dataset.second) { S.second = b.dataset.second; getScene(S.second).then(im => { secondIm = im; showTab("lens"); changed(); }); }
  if (b.dataset.way !== undefined) { const w = COLORWAYS.concat(savedWays)[+b.dataset.way]; S.cw = w.slice(1); if (S.color !== "split") S.color = "duo"; showTab("colour"); changed(); }
  if (b.id === "saveWay") { const name = "My way " + (savedWays.length + 1); savedWays.push([name, ...S.cw]); try { localStorage.setItem("fsl-colorways", JSON.stringify(savedWays)); } catch {} showTab("colour"); toast("Colourway saved"); }
  if (b.id === "chaosBtn") { S.color = "chaos"; S.seed = 1 + (Math.random() * 9999 | 0); showTab("colour"); changed(); }
  if (b.id === "dlCustom") saveFile("My film stock.cube", FSL.cubeText("My film stock", FSL.buildLUT(customParams(S.custom), 33)));
});
const MAP = { sMix2: "mix2", sMix: "mix", sGrain: "grain", sHal: "hal", sLensAmt: "lensAmt", sColorAmt: "colorAmt", sHue: "hue", sPx: "px", sDust: "dust", sLiveSpeed: "liveSpeed", sDepth: "depth" };
const CMAP = { cExp: "exp", cCon: "con", cSat: "sat", cTemp: "temp", cTint: "tint", cFade: "fade", cShHue: "shHue", cShAmt: "shAmt", cHiHue: "hiHue", cHiAmt: "hiAmt" };
$("sPanel").addEventListener("input", e => {
  const t = e.target, id = t.id;
  if (MAP[id]) { S[MAP[id]] = +t.value; if (id === "sHue" && S.color === "none") S.color = "hue"; }
  else if (CMAP[id]) { S.custom[CMAP[id]] = +t.value; }
  else if (/^cw\d$/.test(id)) { S.cw[+id[2]] = t.value; if (S.color === "none") S.color = "duo"; }
  else if (id === "sCap") S.caption = t.value;
  else return;
  syncOutputs(); changed();
});
$("sPanel").addEventListener("change", async e => {
  const t = e.target, id = t.id;
  if (id === "stockSel") { S.stock = t.value; S.useCustom = false; S.noFilm = false; const st = stockById(S.stock); S.grain = Math.round(st.grain * 100); S.hal = Math.round(st.halation * 100); showTab("film"); }
  else if (id === "useCustom" || id === "useCustom2") S.useCustom = t.checked;
  else if (id === "keepFilm") S.keepFilm = t.checked;
  else if (t.dataset.mixtoggle) { const [mk, sk, k] = MIXKEY[t.dataset.mixtoggle], none = { lens: "none", dev: "standard", color: "none" }[t.dataset.mixtoggle]; S[mk] = t.checked;
    if (t.checked) S[sk] = S[k] !== none ? [S[k]] : []; else { S[k] = S[sk][0] || none; S[sk] = []; } showTab(tab); }
  else if (id === "stock2Sel") { S.stock2 = t.value; showTab("film"); }
  else if (id === "cMono") S.custom.mono = t.checked;
  else if (id === "asciiColor") S.asciiColor = t.checked;
  else if (id === "sScr") S.scratches = t.checked; else if (id === "sDirtChk") { S.dirt = t.checked; showTab("scan"); dirtUI(); } else if (id === "sRings") S.rings = t.checked; else if (id === "sDate") S.date = t.checked;
  else if (id === "up2") { const f = t.files[0]; if (!f) return; try { userIm2 = await loadImg(f); secondIm = userIm2; S.second = "upload2"; } catch { $("sMsg").textContent = "That file couldn't be opened."; } }
  else return;
  changed();
});
$("sTabs").addEventListener("click", e => { const b = e.target.closest("button[data-tab]"); if (b) showTab(b.dataset.tab); });

// ================================================================ PROMPT ENGINE (keyword rules, deterministic — no AI)
const RULES = [
  // cameras
  [/holga|toy camera/, s => setCam(s, "holga"), "Holga 120N"], [/diana/, s => setCam(s, "diana"), "Diana F+"], [/nishika/, s => setCam(s, "nishika"), "Nishika N8000"], [/nimslo|3d|wiggle|stereo/, s => setCam(s, "nimslo"), "Nimslo 3D live"],
  [/oktomat|8 lens|eight lens/, s => setCam(s, "oktomat"), "Lomo Oktomat 8-lens"], [/action ?sampler|four frames|4 frames|sequence|live photo/, s => setCam(s, "sampler"), "ActionSampler 4-lens"], [/half[- ]?frame|diptych|pen f/, s => setCam(s, "halfframe"), "Half-frame diptych"],
  [/leica|rangefinder|m6/, s => setCam(s, "leica-m6"), "Leica M6"], [/lc-?a|lomo(?!chrome|graphy)/, s => setCam(s, "lomo-lca"), "LOMO LC-A"], [/rollei|tlr|twin lens/, s => setCam(s, "rollei"), "Rolleiflex"],
  [/hasselblad/, s => setCam(s, "hasselblad"), "Hasselblad"], [/pentax|6x7|\b67\b/, s => setCam(s, "pentax67"), "Pentax 67"], [/xpan|panoram|cinemascope|wide ?screen/, s => setCam(s, "xpan"), "XPan panoramic"],
  [/sx-?70/, s => setCam(s, "polaroid-sx70"), "Polaroid SX-70"], [/polaroid|instant/, s => setCam(s, "polaroid-600"), "Polaroid 600"], [/instax/, s => setCam(s, "instax"), "Instax Mini"],
  [/disposable|single[- ]use|party|flash/, s => setCam(s, "disposable"), "Disposable flash"], [/spy|minox|cold war|surveillance/, s => setCam(s, "minox"), "Minox spy camera"],
  [/pinhole|no lens/, s => setCam(s, "pinhole"), "Pinhole"], [/fish ?eye/, s => setCam(s, "fisheye"), "Fisheye"], [/super ?8|home movie/, s => setCam(s, "super8"), "Super 8"],
  [/sprocket/, s => setCam(s, "sprocket"), "Sprocket Rocket"], [/brownie|1950s|1940s|grandpa/, s => setCam(s, "brownie"), "Kodak Brownie"], [/canon|ae-?1|slr/, s => setCam(s, "canon-ae1"), "Canon AE-1"],
];
const CAM_RULES = RULES.length;
RULES.push(
  [/neon|cyberpunk|night city|blade runner/, s => { s.stock = "cinestill-800t"; s.hal = 85; }, "CineStill 800T neon"], [/night|nocturnal|after dark/, s => { if (s.stock === DEFAULT.stock) s.stock = "vision3-500t"; }, "Vision3 500T night"],
  [/dream|dreamy|ethereal|soft/, s => { s.lens = "soft"; s.lensAmt = 60; }, "Soft-focus glow"], [/pastel|airy|wedding/, s => { s.stock = "pastel-dream"; }, "Pastel overexposed Portra"],
  [/70s|seventies|1970/, s => { s.stock = "eastman-5247"; s.grain = 50; }, "1970s cinema stock"], [/80s|eighties|1980/, s => { s.stock = "kodak-ultramax-400"; s.date = true; }, "80s drugstore + date stamp"],
  [/90s|nineties|y2k|2000s/, s => { s.cam = "disposable"; s.stock = "disposable-flash"; s.date = true; }, "Y2K disposable"], [/vintage|\bold\b|retro|nostalg/, s => { s.dev = "expired"; }, "Exhausted chemistry"],
  [/infrared|military|camouflage|aerochrome/, s => { s.stock = "kodak-aerochrome-iii"; }, "Aerochrome false-colour IR"], [/ghost|white trees|hie/, s => { s.stock = "kodak-hie"; }, "Kodak HIE infrared"],
  [/moonlit|moonlight|day for night/, s => { s.stock = "ir-day-for-night"; }, "Infrared day-for-night"], [/night vision|nvg|tactical/, s => { s.stock = "military-nv-green"; }, "Night-vision phosphor"],
  [/purple|psychedelic|trippy|acid/, s => { s.stock = "lomochrome-purple"; s.color = "psyche"; s.colorAmt = 45; }, "LomoChrome Purple + psychedelic"],
  [/black and white|b&w|\bbw\b|monochrome|noir/, s => { s.stock = "kodak-trix-400"; }, "Tri-X black & white"], [/film noir|crime|gritty/, s => { s.stock = "bleach-noir"; s.dev = "push"; }, "Silver retention noir, pushed"],
  [/blockbuster|teal|orange|action movie/, s => { s.stock = "teal-orange"; s.cam = "xpan"; }, "Teal & orange widescreen"], [/hollywood|cinematic|movie|film look/, s => { s.stock = "hollywood-standard"; }, "Hollywood Vision3 → 2383"],
  [/epic|adventure/, s => { s.stock = "golden-epic"; }, "Golden Epic"], [/rich|expensive|premium|velvet/, s => { s.stock = "velvet-blacks"; }, "Velvet rich blacks"], [/hong kong|step print/, s => { s.stock = "hongkong-night"; }, "Hong Kong night"],
  [/landscape|mountain|autumn|vivid|saturated/, s => { s.stock = "fuji-velvia-50"; }, "Velvia 50"], [/portrait|skin|warm/, s => { if (s.stock === DEFAULT.stock) s.stock = "kodak-portra-400"; }, "Portra 400"],
  [/summer|holiday|beach|sunny|golden/, s => { s.stock = "kodak-gold-200"; s.lens = s.lens === "none" ? "leak" : s.lens; }, "Kodak Gold + light leak"], [/kodachrome|national geographic|americana/, s => { s.stock = "kodachrome-64"; }, "Kodachrome 64"],
  [/redscale|\bfire\b|\bhell\b|\bred\b/, s => { s.stock = "harman-red-125"; }, "Harman Red 125 redscale"], [/expired|faded|found/, s => { s.stock = "expired-film"; }, "Expired film"],
  [/tilt|miniature|toy town/, s => { s.lens = "tilt"; }, "Tilt-shift"], [/swirl|helios|bokeh/, s => { s.lens = "swirl"; }, "Swirly bokeh"], [/prism/, s => { s.lens = "prism"; }, "Prism"], [/kaleido/, s => { s.lens = "kaleido"; }, "Kaleidoscope"],
  [/leak/, s => { s.lens = "leak"; }, "Light leak"], [/anamorphic|streak|flare/, s => { s.lens = "anamorphic"; }, "Anamorphic streaks"], [/zoom/, s => { s.lens = "zoom"; }, "Zoom burst"], [/motion blur|speed|panning/, s => { s.lens = "motion"; }, "Panning blur"],
  [/double|multiple exposure|overlay/, s => { s.lens = "double"; }, "Double exposure"], [/freelens/, s => { s.lens = "freelens"; }, "Freelensing"],
  [/cyanotype|blueprint|sun ?print/, s => { s.dev = "cyanotype"; }, "Cyanotype print"], [/platinum|palladium/, s => { s.dev = "platinum"; }, "Platinum print"], [/lith/, s => { s.dev = "lith"; }, "Lith print"],
  [/van dyke|brown print|sepia/, s => { s.dev = "vandyke"; }, "Van Dyke brown"], [/salt print|talbot|1840/, s => { s.dev = "salt"; }, "Salt print"], [/tintype|wet plate|civil war|1860/, s => { s.dev = "tintype"; }, "Tintype"],
  [/daguerre|1839/, s => { s.dev = "dag"; }, "Daguerreotype"], [/emulsion lift|transfer/, s => { s.dev = "lift"; }, "Emulsion lift"], [/\bcross|x-?pro/, s => { s.dev = "xpro"; }, "Cross-processed"], [/bleach/, s => { s.dev = "bleach"; }, "Bleach bypass"],
  [/push|grainy|grain/, s => { s.dev = "push"; s.grain = Math.max(s.grain, 60); }, "Pushed 2 stops"], [/coffee|caffenol/, s => { s.dev = "caffenol"; }, "Caffenol"], [/stand dev/, s => { s.dev = "stand"; }, "Stand development"],
  [/thermal|\bheat\b/, s => { s.color = "thermal"; }, "Thermal camera"], [/invert|negative/, s => { s.color = "invert"; }, "Uninverted negative"], [/solari/, s => { s.color = "solar"; }, "Solarized"],
  [/vaporwave|miami/, s => { s.color = "duo"; s.cw = ["#2b1055", "#ff3ea5", "#3ef0ff"]; }, "Vaporwave colourway"], [/matrix|hacker/, s => { s.color = "duo"; s.cw = ["#000800", "#0f7a2a", "#b6ff9e"]; }, "Matrix colourway"],
  [/wild|chaos|random|crazy/, s => { s.color = "chaos"; s.seed = 1 + (Math.random() * 9999 | 0); }, "Chaos colour shift"], [/pop art|screen ?print|warhol/, s => { s.color = "poster"; }, "Posterized"],
  [/game ?boy/, s => { s.pixel = "gameboy"; s.px = 5; }, "Game Boy"], [/\bnes\b|8-?bit|video game|nintendo|retro game/, s => { if (s.pixel === "none") { s.pixel = "nes"; s.px = 5; } }, "NES 8-bit"], [/pico/, s => { s.pixel = "pico8"; }, "PICO-8"],
  [/commodore|c64/, s => { s.pixel = "c64"; }, "Commodore 64"], [/\bcga\b|\bdos\b/, s => { s.pixel = "cga"; }, "CGA"], [/macintosh|1-?bit|mac paint/, s => { s.pixel = "mac"; }, "1-bit Mac"], [/ascii|text art|terminal/, s => { s.pixel = "ascii"; }, "ASCII"],
  [/halftone|newspaper|comic/, s => { s.pixel = "halftone"; }, "Halftone"], [/riso/, s => { s.pixel = "riso"; }, "Risograph"], [/crt|arcade|\btv\b/, s => { s.pixel = "crt"; }, "CRT"], [/vhs|tape|camcorder/, s => { s.pixel = "vhs"; }, "VHS"],
  [/pixel ?sort/, s => { s.pixel = "sort"; }, "Pixel sort"], [/glitch|datamosh|broken/, s => { s.pixel = "glitch"; }, "Glitch"], [/pixel/, s => { if (s.pixel === "none") s.pixel = "pixel"; }, "Pixelated"], [/virtual boy/, s => { s.pixel = "vboy"; }, "Virtual Boy"],
  [/noritsu/, s => { s.scanner = "noritsu"; }, "Noritsu scan"], [/frontier/, s => { s.scanner = "frontier"; }, "Frontier scan"], [/flatbed|epson/, s => { s.scanner = "flatbed"; }, "Flatbed"], [/drum/, s => { s.scanner = "drum"; }, "Drum scan"],
  [/film edge|rebate|border/, s => { s.frame = "rebate"; }, "Film edge"], [/contact sheet/, s => { s.frame = "contact"; }, "Contact sheet"], [/slide mount|slide/, s => { s.frame = "slide"; }, "Slide mount"],
  [/\b(no|without|remove|clean up) (the )?(dust|scratch)/, s => { s.dirt = false; }, "No dust or scratches"], [/(?<!no |without |remove |clean up )\b(dust|dirty|scratch)/, s => { s.dirt = true; s.dust = 70; s.scratches = true; }, "Dust & scratches"], [/date stamp|timestamp/, s => { s.date = true; }, "Date stamp"], [/clean|pristine|sharp/, s => { s.dirt = false; s.scanner = "drum"; }, "Clean drum scan"],
);
function setCam(s, id) { s.cam = id; s.stock = camById(id).film; }
function runRules(text, s, hits = []) {
  const t = " " + text.toLowerCase() + " ";
  for (const [re, f, label] of RULES.slice(0, CAM_RULES)) if (re.test(t)) { f(s); hits.push(label); break; }
  for (const [re, f, label] of RULES.slice(CAM_RULES)) if (re.test(t)) { f(s); hits.push(label); }
  const toks = t.replace(/[^a-z0-9 ]/g, " ");
  for (const st of DATA.stocks) { const key = st.name.toLowerCase().split(" / ")[0].replace(/\(.*?\)/g, "").replace(/^(kodak|fujifilm|ilford|harman|agfa|lomography)\s+/, "").replace(/[^a-z0-9 ]/g, " ").trim(); if (key.length > 3 && toks.includes(" " + key)) { s.stock = st.id; hits.push(st.name.split(" / ")[0]); break; } }
  return hits;
}
function parsePrompt(text) {
  const s = deep(DEFAULT); s.src = S.src; s.second = S.second; s.seed = 1 + (Math.random() * 9999 | 0); s.cw = S.cw.slice(); s.keepFilm = S.keepFilm;
  const hits = runRules(text, s), st = stockById(s.stock);
  if (!/grain/.test(text)) s.grain = Math.round(st.grain * 100); if (!/neon/.test(text)) s.hal = Math.round(st.halation * 100);
  return { s, hits };
}
function delta(text) { const s = deep(DEFAULT), hits = runRules(text, s); const keys = Object.keys(s).filter(k => k !== "seed" && JSON.stringify(s[k]) !== JSON.stringify(DEFAULT[k])); return { s, keys, hits }; }
function applyPrompt(text, add = false) {
  if (add) { const d = delta(text); d.keys.forEach(k => S[k] = deep(d.s[k])); if (d.keys.includes("stock")) { const st = stockById(S.stock); S.grain = Math.round(st.grain * 100); S.hal = Math.round(st.halation * 100); }
    $("sUnderstood").innerHTML = d.hits.length ? "Added: " + d.hits.map(h => `<span class="chip">${esc(h)}</span>`).join(" ") : `<span class="note">No keywords recognised.</span>`; }
  else { const { s, hits } = parsePrompt(text); S = s;
    $("sUnderstood").innerHTML = hits.length ? "Built: " + hits.map(h => `<span class="chip">${esc(h)}</span>`).join(" ") : `<span class="note">No keywords recognised. Try a camera, era, mood or print, or tap the menus.</span>`; }
  showTab(tab); getScene(S.second).then(im => { secondIm = im || secondIm; changed(); });
}
const PMENUS = [
  ["Mood", ["dreamy", "gritty", "nostalgic", "psychedelic", "noir", "rich", "epic", "wild", "clean"]], ["Era", ["1860s tintype", "1950s", "70s", "80s", "90s", "Y2K"]],
  ["Light", ["golden summer", "neon night", "moonlit", "flash party", "infrared", "hong kong"]], ["Camera", ["Holga", "Nimslo 3D", "Nishika", "ActionSampler", "Oktomat", "Leica", "Polaroid", "Instax", "Hasselblad", "XPan panoramic", "Minox spy camera", "pinhole", "Super 8", "half-frame", "fisheye"]],
  ["Lens", ["tilt-shift", "swirly bokeh", "prism", "kaleidoscope", "light leak", "anamorphic flare", "zoom burst", "double exposure"]], ["Print", ["cyanotype", "platinum", "lith print", "salt print", "daguerreotype", "emulsion lift", "cross-processed", "bleach bypass"]],
  ["Colour", ["vaporwave", "matrix", "thermal", "negative", "solarized", "pop art", "chaos"]], ["Pixel", ["Game Boy", "NES 8-bit", "PICO-8", "Commodore 64", "ASCII", "halftone", "riso", "CRT", "VHS", "pixel sort", "glitch"]],
  ["Finish", ["film edge", "contact sheet", "slide mount", "dusty", "date stamp", "Noritsu", "Frontier", "drum scan"]],
];
const SURPRISE_BITS = { a: ["dreamy", "gritty", "wild", "nostalgic", "psychedelic", "clean", "rich", "epic"], b: ["golden summer", "neon night", "infrared forest", "70s road trip", "Y2K party", "moonlit"], c: PMENUS[3][1], d: PMENUS[4][1].concat(["", ""]), e: PMENUS[5][1].concat(["", "", ""]), f: PMENUS[7][1].concat(["", "", "", ""]), g: ["film edge", "contact sheet", "dusty", "slide mount", ""] };
function surprise() { const p = k => SURPRISE_BITS[k][Math.random() * SURPRISE_BITS[k].length | 0]; return [p("a"), p("b"), "on a", p("c"), p("d"), p("e"), p("f"), p("g")].filter(Boolean).join(" ").replace(/\s+/g, " "); }
$("sPmenus").innerHTML = PMENUS.map(([n, items]) => `<details class="pm"><summary>${n}</summary><div><p class="note" style="width:100%;margin:0 0 4px">Tap to add · tap a lit one to remove</p>${items.map(i => `<button type="button" class="mini" data-add="${esc(i)}" aria-pressed="false">${esc(i)}</button>`).join("")}</div></details>`).join("");
function refreshMenus() {
  if (!DATA) return;
  document.querySelectorAll("#sPmenus [data-add]").forEach(b => { const d = delta(b.dataset.add); const on = d.keys.length > 0 && d.keys.every(k => k === "grain" || k === "hal" || JSON.stringify(S[k]) === JSON.stringify(d.s[k])); b.setAttribute("aria-pressed", on); });
}
$("sPmenus").addEventListener("click", e => {
  const b = e.target.closest("[data-add]"); if (!b) return; const d = delta(b.dataset.add); const dt = b.closest("details"); if (dt) dt.open = false;
  if (b.getAttribute("aria-pressed") === "true") { d.keys.forEach(k => { if (k !== "grain" && k !== "hal") S[k] = deep(DEFAULT[k]); }); toast(`Removed "${b.dataset.add}"`); }
  else { d.keys.forEach(k => S[k] = deep(d.s[k])); if (d.keys.includes("stock")) { const st = stockById(S.stock); S.grain = Math.max(S.grain, 0); S.hal = Math.round(st.halation * 100); } toast(`Added "${b.dataset.add}"`); }
  showTab(tab); getScene(S.second).then(im => { secondIm = im || secondIm; changed(); });
});
document.addEventListener("click", e => { if (!e.target.closest(".pm")) document.querySelectorAll(".pm[open]").forEach(d => d.open = false); });
$("sForm").addEventListener("submit", e => { e.preventDefault(); const v = $("sPrompt").value.trim(); if (!v) return; applyPrompt(v, e.submitter && e.submitter.id === "sAdd"); $("sPrompt").value = ""; $("sPrompt").placeholder = `Last: "${v.slice(0, 60)}" · type another`; });
$("sSurprise").onclick = () => { const t = surprise(); $("sPrompt").value = t; applyPrompt(t); };
function resetAll() { S = Object.assign(deep(DEFAULT), { src: S.src }); $("sPrompt").value = ""; $("sUnderstood").textContent = ""; showTab(tab); changed(); toast("Everything reset (Z to undo)"); }
$("sReset").onclick = resetAll;

// ================================================================ actions
let DL = null; window.claude?.use?.("downloads").then(d => DL = d).catch(() => {});
async function saveFile(name, data) { if (!DL) { $("sMsg").textContent = "Saving isn't available in this view. Open the page on claude.ai to download."; return; } try { await DL.save({ filename: name, data }); $("sMsg").textContent = "Saved " + name; } catch { $("sMsg").textContent = "Save cancelled."; } }
let animating = false;
async function guard(fn) { if (animating) return; animating = true; document.querySelectorAll(".sact button").forEach(b => b.disabled = true); try { await fn(); } catch (e) { console.error(e); } animating = false; document.querySelectorAll(".sact button").forEach(b => b.disabled = false); undoUI(); overlay.hidden = true; out.style.opacity = 1; }
const shoot = () => guard(async () => { S.seed = 1 + (Math.random() * 9999 | 0); render(); await new Promise(r => { const w = () => busy ? setTimeout(w, 30) : r(); w(); });
  const cam = camById(S.cam), stock = stockById(S.stock); await FSLCams.shoot(overlay, out, cam, S.useCustom ? "Custom stock" : stock.name); commit(); });
const darkroom = () => guard(async () => { await FSLCams.darkroom(overlay, out, DEV.find(d => d.id === S.dev)); });
const scanAnim = () => guard(async () => { const sc = SCANNERS.find(s => s.id === S.scanner); await FSLCams.scan(overlay, out, sc.id === "none" ? "Digitizing" : sc.name); });
const saveImg = () => out.toBlob(b => saveFile(`${(camById(S.cam).name + " " + stockById(S.stock).name.split(" / ")[0]).replace(/[^A-Za-z0-9 ._-]/g, "")}.png`, b), "image/png");
$("sShoot").onclick = shoot; $("sDark").onclick = darkroom; $("sScan").onclick = scanAnim; $("sSave").onclick = saveImg; $("sUndo").onclick = undo; $("sRedo").onclick = redo;
$("sRec").onclick = () => guard(async () => {
  if (!out.captureStream || !window.MediaRecorder) { $("sMsg").textContent = "This browser can't record video."; return; }
  const st = out.captureStream(30), VF = vidFmt(), rec = new MediaRecorder(st, { mimeType: VF.mime }), chunks = [];
  rec.ondataavailable = e => chunks.push(e.data); const done = new Promise(r => rec.onstop = r); rec.start(); $("sMsg").textContent = "Recording 4 seconds…";
  await new Promise(r => setTimeout(r, 4000)); rec.stop(); await done; await saveFile(`${camById(S.cam).name} live photo.${VF.ext}`.replace(/[^A-Za-z0-9 ._-]/g, ""), new Blob(chunks, { type: VF.type }));
});
const toggleLive = () => { livePaused = !livePaused; $("sLive").classList.toggle("paused", livePaused); $("sLive").setAttribute("aria-pressed", !livePaused); toast(livePaused ? "Live paused" : "Live playing"); };
$("sLive").onclick = toggleLive;
const toggleSound = () => { const b = $("sSound"), on = b.getAttribute("aria-pressed") !== "true"; b.setAttribute("aria-pressed", on); FSLCams.setSound(on); b.textContent = on ? "Sound on" : "Sound off"; };
$("sSound").onclick = toggleSound;
// compare (hold)
function compare(on) {
  if (on === comparing || !srcIm) return; comparing = on;
  if (on) { const cam = camById(S.cam), raw = toCanvas(crop(srcIm, cam.multi ? cam.aspect : cam.aspect, 900)), g = out.getContext("2d"); g.fillStyle = "#000"; g.fillRect(0, 0, out.width, out.height);
    const sc = Math.min(out.width / raw.width, out.height / raw.height); g.drawImage(raw, (out.width - raw.width * sc) / 2, (out.height - raw.height * sc) / 2, raw.width * sc, raw.height * sc); $("sCmpTag").hidden = false; }
  else { $("sCmpTag").hidden = true; if (lastCanvas) show(lastCanvas); }
}
// compare modes, split drag and the little preview window
$("sCmp").addEventListener("click", e => { const b = e.target.closest("[data-v]"); if (b) setView(b.dataset.v); });
$("sMiniBox").addEventListener("click", () => setView(viewMode === "before" ? "final" : "before"));
{ let dragS = false; const setS = e => { const r = out.getBoundingClientRect(); splitAt = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)); if (viewMode !== "split") setView("split"); else if (lastCanvas) show(lastCanvas); };
  out.addEventListener("pointerdown", e => { if (viewMode !== "split" || !lastCanvas) return; dragS = true; out.setPointerCapture(e.pointerId); setS(e); });
  out.addEventListener("pointermove", e => { if (dragS) setS(e); }); out.addEventListener("pointerup", () => dragS = false); }
// dust & scratches: off by default, one button turns them on and off
function dirtUI() { const b = $("sDirt"); if (b) { b.setAttribute("aria-pressed", !!S.dirt); b.querySelector("span").textContent = S.dirt ? "Dust & scratches: on" : "Dust & scratches: off"; } }
$("sDirt").onclick = () => { S.dirt = !S.dirt; if (S.dirt && !S.dust) S.dust = 35; dirtUI(); if (tab === "scan") showTab("scan"); changed(); toast(S.dirt ? "Dust & scratches on" : "Clean scan: no dust or scratches"); };
const cb = $("sCompare");
cb.addEventListener("pointerdown", () => compare(true)); ["pointerup", "pointerleave", "pointercancel"].forEach(ev => cb.addEventListener(ev, () => compare(false)));

// photos
function markPhotos() { document.querySelectorAll("#sPhotos [data-src]").forEach(x => x.setAttribute("aria-pressed", x.dataset.src === S.src)); }
function photoRow() {
  $("sPhotos").innerHTML = SCENES.map(([id, n]) => `<button class="ph" data-src="${id}" aria-pressed="${S.src === id}" title="${esc(n)}"><img src="photo_${id}.jpg" alt="" loading="lazy"><span>${esc(n)}</span></button>`).join("")
    + uploads.map((u, i) => `<button class="ph" data-src="u${i}" aria-pressed="${S.src === "u" + i}" title="${esc(u.name)}"><img src="${u.thumb}" alt=""><span>${esc(u.name)}</span></button>`).join("")
    + `<label class="ph add" for="sUp"><b>+</b><span>Add photos</span></label>`;
}
async function setSrc(id) { const im = await getScene(id); if (!im) return; srcIm = im; S.src = id; markPhotos(); vidUI(); changed(); if (tab === "film") showTab("film"); }
$("sPhotos").addEventListener("click", e => { const b = e.target.closest("[data-src]"); if (b) setSrc(b.dataset.src); });
// ---- video clips: scrub any frame through the full pipeline, then render the whole clip to a WebM
function grabFrame(v) { const s = Math.min(1, 1100 / Math.max(v.videoWidth, v.videoHeight)), c = document.createElement("canvas"); c.width = Math.round(v.videoWidth * s); c.height = Math.round(v.videoHeight * s); c.getContext("2d").drawImage(v, 0, 0, c.width, c.height); return fromCanvas(c); }
const seekTo = (v, t) => new Promise(res => { const done = () => { v.removeEventListener("seeked", done); setTimeout(res, 20); }; v.addEventListener("seeked", done); v.currentTime = Math.min(Math.max(0, t), Math.max(0, v.duration - 0.05)); });
function loadVideo(f) { return new Promise((res, rej) => { const v = document.createElement("video"); v.muted = true; v.playsInline = true; v.preload = "auto"; v.src = URL.createObjectURL(f);
  v.onloadeddata = async () => { await seekTo(v, Math.min(0.1, v.duration / 2)); res(v); }; v.onerror = () => rej(new Error("unplayable")); }); }
const curVideo = () => { const u = /^u\d+$/.test(S.src) ? uploads[+S.src.slice(1)] : null; return u && u.video ? u : null; };
function vidUI() { const u = curVideo(); $("sVid").hidden = !u; if (u) { $("sVidSeek").max = Math.round(u.video.duration * 100); $("sVidSeek").value = Math.round(u.video.currentTime * 100); $("sVidTime").textContent = `${u.video.currentTime.toFixed(1)} / ${u.video.duration.toFixed(1)} s`; } }
$("sVidSeek").addEventListener("input", async e => { const u = curVideo(); if (!u) return; await seekTo(u.video, e.target.value / 100); u.im = srcIm = grabFrame(u.video); vidUI(); req(); });
$("sVidRender").addEventListener("click", async () => {
  const u = curVideo(); if (!u) return; if (!window.MediaRecorder || !out.captureStream) { $("sMsg").textContent = "This browser can't record video."; return; }
  const fps = +$("sVidFps").value, dur = Math.min(u.video.duration, +$("sVidMax").value), n = Math.max(1, Math.floor(dur * fps)), frames = [], btn = $("sVidRender"), prog = $("sVidProg");
  btn.disabled = true; prog.hidden = false; const keep = { RES, srcIm, t: u.video.currentTime }; RES = 640; stopLive();
  try {
    for (let k = 0; k < n; k++) {
      await seekTo(u.video, k / fps); srcIm = grabFrame(u.video);
      const { im, post, cam, stock } = renderPipeline(); frames.push(await createImageBitmap(frameCanvas(post2(im, post, cam), S, cam, stock)));
      prog.value = (k + 1) / n * 0.8; $("sVidTime").textContent = `Developing frame ${k + 1} of ${n}`; await new Promise(r => setTimeout(r, 0));
    }
    const c = document.createElement("canvas"); c.width = frames[0].width; c.height = frames[0].height; const g = c.getContext("2d"), st = c.captureStream(fps);
    const VF = vidFmt(), rec = new MediaRecorder(st, { mimeType: VF.mime, videoBitsPerSecond: 8e6 }), chunks = [];
    rec.ondataavailable = e => chunks.push(e.data); const done = new Promise(r => rec.onstop = r); g.drawImage(frames[0], 0, 0); rec.start();
    for (let k = 0; k < frames.length; k++) { g.drawImage(frames[k], 0, 0); out.getContext("2d").drawImage(frames[k], 0, 0, out.width, out.height); prog.value = 0.8 + (k + 1) / frames.length * 0.2; $("sVidTime").textContent = `Recording ${k + 1} / ${frames.length}`; await new Promise(r => setTimeout(r, 1000 / fps)); }
    rec.stop(); await done; await saveFile(`${u.name} ${camById(S.cam).name}.${VF.ext}`.replace(/[^A-Za-z0-9 ._-]/g, ""), new Blob(chunks, { type: VF.type }));
  } catch (e) { console.error(e); $("sMsg").textContent = "Video render failed: " + e.message; }
  RES = keep.RES; await seekTo(u.video, keep.t); u.im = srcIm = grabFrame(u.video); btn.disabled = false; prog.hidden = true; vidUI(); req();
});
async function addFiles(files) {
  let last = null;
  for (const f of files) {
    if (/^video\//.test(f.type) || /\.(mp4|mov|m4v|webm)$/i.test(f.name)) { try { const v = await loadVideo(f), im = grabFrame(v), c = toCanvas(region(im, 0, 0, im.w, im.h, 120, Math.round(120 * im.h / im.w))); uploads.push({ name: f.name.replace(/\.[^.]+$/, "").slice(0, 18), im, thumb: c.toDataURL("image/jpeg", .7), video: v }); last = "u" + (uploads.length - 1); } catch { $("sMsg").textContent = `Your browser can't play ${f.name}. Try an H.264 MP4.`; } continue; }
    if (!/^image\//.test(f.type)) continue; try { const im = await loadImg(f), c = toCanvas(region(im, 0, 0, im.w, im.h, 120, Math.round(120 * im.h / im.w))); uploads.push({ name: f.name.replace(/\.[^.]+$/, "").slice(0, 18), im, thumb: c.toDataURL("image/jpeg", .7) }); last = "u" + (uploads.length - 1); } catch { $("sMsg").textContent = `${f.name} couldn't be opened.`; } }
  photoRow(); if (last) setSrc(last);
}
$("sUp").onchange = e => addFiles([...e.target.files]);
const stage = $("sStage");
stage.addEventListener("dragover", e => { e.preventDefault(); stage.classList.add("drop"); });
stage.addEventListener("dragleave", () => stage.classList.remove("drop"));
stage.addEventListener("drop", e => { e.preventDefault(); stage.classList.remove("drop"); addFiles([...e.dataTransfer.files]); });

// ================================================================ keyboard shortcuts
const KEYS = [["Space", "Shoot"], ["D", "Darkroom"], ["K", "Scan"], ["S", "Save image"], ["Z / Ctrl+Z", "Undo"], ["Shift+Z / Ctrl+Y", "Redo"], ["B (hold)", "Compare with the original"], ["X", "Remove the effect in the open tab"],
  ["[ and ]", "Previous / next option in the open tab"], ["1–7", "Camera, Film, Lens, Develop, Colour, Pixel, Scan tabs"], ["G", "Next sample photo"], ["N", "Surprise me"], ["L", "Pause / play Live Photo"], ["M", "Sound on/off"], ["/", "Type a prompt"], ["R", "Reset everything"], ["?", "Show this list"]];
$("sKeys").innerHTML = `<h3>Keyboard shortcuts</h3><dl>${KEYS.map(([k, d]) => `<dt><kbd>${k}</kbd></dt><dd>${d}</dd>`).join("")}</dl><button class="btn" id="sKeysClose">Close</button>`;
const keysDlg = $("sKeys"); $("sHelp").onclick = () => keysDlg.showModal(); keysDlg.addEventListener("click", e => { if (e.target.id === "sKeysClose" || e.target === keysDlg) keysDlg.close(); });
const CYCLE = { camera: [() => CAMS, "cam"], film: [() => DATA.stocks, "stock"], lens: [() => LENSES, "lens"], develop: [() => DEV, "dev"], colour: [() => COLORS, "color"], pixel: [() => PIXELS, "pixel"], scan: [() => SCANNERS, "scanner"] };
function cycle(dir) {
  const [list, key] = CYCLE[tab], L = list(), i = L.findIndex(o => o.id === S[key]), n = L[(i + dir + L.length) % L.length];
  if (key === "cam") pickCam(n.id); else { S[key] = n.id; if (key === "stock") { S.useCustom = false; S.grain = Math.round(n.grain * 100); S.hal = Math.round(n.halation * 100); } }
  showTab(tab); changed(); toast(n.name);
}
function inStudio() { const r = $("studio").getBoundingClientRect(); return r.top < innerHeight * 0.6 && r.bottom > innerHeight * 0.3; }
document.addEventListener("keydown", e => {
  if (e.key === "Escape") document.querySelectorAll(".pm[open]").forEach(d => d.open = false);
  const t = e.target; if (t.closest && t.closest("input, textarea, select, [contenteditable]")) return; if (keysDlg.open && e.key !== "?") return;
  if (!inStudio() && e.key !== "?") return;
  const k = e.key, mod = e.ctrlKey || e.metaKey;
  const act = (fn) => { e.preventDefault(); fn(); };
  if (mod && (k === "z" || k === "Z")) return act(e.shiftKey ? redo : undo);
  if (mod && (k === "y" || k === "Y")) return act(redo);
  if (mod || e.altKey) return;
  switch (k) {
    case " ": return act(shoot); case "d": case "D": return act(darkroom); case "k": case "K": return act(scanAnim); case "s": case "S": return act(saveImg);
    case "z": return act(undo); case "Z": return act(redo); case "x": case "X": return act(clearTab); case "[": return act(() => cycle(-1)); case "]": return act(() => cycle(1));
    case "g": case "G": return act(() => { const ids = SCENES.map(s => s[0]).concat(uploads.map((_, i) => "u" + i)), i = ids.indexOf(S.src); setSrc(ids[(i + 1) % ids.length]); });
    case "n": case "N": return act(() => $("sSurprise").click()); case "l": case "L": return act(toggleLive); case "m": case "M": return act(toggleSound);
    case "/": return act(() => $("sPrompt").focus()); case "r": case "R": return act(resetAll); case "?": return act(() => keysDlg.open ? keysDlg.close() : keysDlg.showModal());
    case "b": case "B": if (!e.repeat) { e.preventDefault(); compare(true); } return;
  }
  if (/^[1-7]$/.test(k)) act(() => showTab(TAB_ORDER[+k - 1]));
});
document.addEventListener("keyup", e => { if (e.key === "b" || e.key === "B") compare(false); });

// ================================================================ Look LUT (per-pixel parts only) — used by the PowerGrade builder
function lookLUT(st, N = 33, { film = true, scanner = true } = {}) {
  const prev = S; S = st;
  try {
    const im = IMG(N * N * N, 1); let o = 0;
    for (let b = 0; b < N; b++) for (let g = 0; g < N; g++) for (let r = 0; r < N; r++) { im.d[o++] = r / (N - 1); im.d[o++] = g / (N - 1); im.d[o++] = b / (N - 1); }
    if (film) { const stock = stockById(st.stock), p = st.useCustom ? customParams(st.custom) : stock.p; lutApply(im, FSL.buildLUT(p, 33), 33, st.mix / 100); }
    const dv = DEV.find(x => x.id === st.dev);
    if (dv && dv.id !== "standard") { if (dv.pre === "ortho") each(im, (d, i) => { const y = cl(d[i] * -0.05 + d[i + 1] * 0.55 + d[i + 2] * 0.5); d[i] = d[i + 1] = d[i + 2] = y; }); if (dv.p) lutApply(im, lutFor("dev:" + dv.id, dv.p), 25, 1); }
    colorStage(im, st);
    if (PAL[st.pixel]) quantize(im, PAL[st.pixel], "none", 1);
    if (scanner) { const sc = SCANNERS.find(x => x.id === st.scanner); if (sc && sc.p && sc.id !== "none") lutApply(im, lutFor("scan:" + sc.id, sc.p), 25, 1); }
    return im.d;
  } finally { S = prev; }
}

// ================================================================ boot
(async () => {
  DATA = await FSLData.load();
  addEventListener("fsl:mystocks", () => { if (tab === "film") showTab("film"); });
  if (!DATA.stocks.some(s => s.id === S.stock)) S.stock = DEFAULT.stock;
  if (!CAMS.some(c => c.id === S.cam)) S.cam = DEFAULT.cam;
  if (!SCENES.some(s => s[0] === S.src)) S.src = "barn"; if (!SCENES.some(s => s[0] === S.second)) S.second = "lake";
  photoRow();
  srcIm = await getScene(S.src); secondIm = await getScene(S.second === "upload2" ? "lake" : S.second);
  showTab("camera"); render(); commit(); refreshMenus();
})();
// render any recipe on any image without touching the Studio's own state (used by the stock room previews)
function renderWith(st, im, res) {
  const prevS = S, prevSrc = srcIm, prevRes = RES; S = Object.assign(deep(DEFAULT), st); if (im) srcIm = im; if (res) RES = res;
  try { if (!DATA.stocks.some(x => x.id === S.stock)) S.stock = DEFAULT.stock; const { im: o, post, cam, stock } = renderPipeline(); return frameCanvas(post2(o, post, cam), S, cam, stock); } finally { S = prevS; srcIm = prevSrc; RES = prevRes; }
}
window.FSLStudio = { renderWith, applyNode: (g, v) => { applyTile(g, v); showTab(tab); changed(); }, isActive, get ready() { return !!(DATA && srcIm); }, toCanvas, crop, loadImg, addFiles: f => addFiles(f), get srcIm() { return srcIm; }, get state() { return S; }, applyPrompt, render, parsePrompt, LENSES, DEV, COLORS, PIXELS, SCANNERS, FRAMES, CAMS, lookLUT, customParams, stockById, camById, DEFAULT,
  setState: s => { S = Object.assign(S, s); showTab(tab); changed(); }, undo, redo, get busy() { return busy; } };
}
