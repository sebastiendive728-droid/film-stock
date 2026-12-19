// Film Stock Lab: Sound lab. A library of sound effects that are all synthesised by code in your browser (Web Audio,
// rendered offline), so there are no samples and nothing to license. Play, download each as a WAV, collect them in a
// basket that checks out as one zip filed by category, or describe what you want and the designer makes variations.
(() => {
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const I = n => `<svg class="i"><use href="#i-${n}"/></svg>`;
const SR = 44100;
const rng = seed => { let s = (seed * 2654435761) >>> 0 || 1; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; };
const lerp = (a, b, t) => a + (b - a) * t;
const ST = n => Math.pow(2, n / 12);

// ---------------------------------------------------------------- building blocks
function noiseBuf(ctx, dur, color = "white", r = Math.random, hold = 1) {
  const n = Math.max(1, Math.ceil(dur * SR)), b = ctx.createBuffer(1, n, SR), d = b.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0, v = 0;
  for (let i = 0; i < n; i++) {
    if (i % hold === 0) {
      const w = r() * 2 - 1;
      if (color === "pink") { b0 = .99886 * b0 + w * .0555179; b1 = .99332 * b1 + w * .0750759; b2 = .969 * b2 + w * .153852; b3 = .8665 * b3 + w * .3104856; b4 = .55 * b4 + w * .5329522; b5 = -.7616 * b5 - w * .016898; v = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * .5362) * .11; b6 = w * .115926; }
      else if (color === "brown") { last = (last + .02 * w) / 1.02; v = last * 3.5; }
      else v = w;
    }
    d[i] = v;
  }
  return b;
}
function shape(g, t0, dur, kind = "perc", peak = .5, a = .004, at = .5) {
  const P = g.gain; P.setValueAtTime(.0001, t0);
  if (kind === "perc") { P.exponentialRampToValueAtTime(peak, t0 + a); P.exponentialRampToValueAtTime(.0001, t0 + Math.max(dur, a + .005)); }
  else if (kind === "swell") { P.exponentialRampToValueAtTime(peak, t0 + Math.max(.01, dur * at)); P.exponentialRampToValueAtTime(.0001, t0 + dur); }
  else if (kind === "rise") { P.exponentialRampToValueAtTime(peak, t0 + dur * .96); P.linearRampToValueAtTime(.0001, t0 + dur); }
  else { const f = Math.min(a > .004 ? a : .04, dur * .3); P.linearRampToValueAtTime(peak, t0 + f); P.setValueAtTime(peak, t0 + dur - Math.min(.3, dur * .25)); P.linearRampToValueAtTime(.0001, t0 + dur); }
  return g;
}
function panTo(ctx, node, dst, pan) {
  if (pan == null) { node.connect(dst); return; }
  const p = ctx.createStereoPanner();
  if (Array.isArray(pan)) { p.pan.setValueAtTime(pan[0], pan[2] || 0); p.pan.linearRampToValueAtTime(pan[1], (pan[2] || 0) + (pan[3] || 1)); } else p.pan.value = pan;
  node.connect(p); p.connect(dst);
}
function filt(ctx, type, f, q = .7, f2, t0 = 0, dur = 1, curve) {
  const b = ctx.createBiquadFilter(); b.type = type; b.Q.value = q;
  if (curve) { b.frequency.value = Math.max(10, f); b.frequency.setValueCurveAtTime(new Float32Array(curve.map(v => Math.max(10, v))), t0, dur); return b; }
  b.frequency.setValueAtTime(Math.max(10, f), t0);
  if (f2) b.frequency.exponentialRampToValueAtTime(Math.max(10, f2), t0 + dur);
  return b;
}
// one oscillator voice
function tone(ctx, dst, o) {
  const t0 = o.t || 0, dur = o.dur || .2, os = ctx.createOscillator();
  os.type = o.type || "sine"; os.frequency.setValueAtTime(Math.max(1, o.f), t0);
  if (o.f2) os.frequency.exponentialRampToValueAtTime(Math.max(1, o.f2), t0 + (o.glide || dur));
  if (o.det) os.detune.value = o.det;
  if (o.vib) { const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = o.vib[0]; lg.gain.value = o.vib[1]; l.connect(lg); lg.connect(os.frequency); l.start(t0); l.stop(t0 + dur + .05); }
  const g = shape(ctx.createGain(), t0, dur, o.env || "perc", o.g ?? .4, o.a ?? .004, o.at ?? .5);
  let n = os; if (o.lp) { const f = filt(ctx, "lowpass", o.lp, o.q || .7, o.lp2, t0, dur); n.connect(f); n = f; }
  n.connect(g); panTo(ctx, g, dst, o.pan); os.start(t0); os.stop(t0 + dur + .05);
  return os;
}
// one noise voice through a filter
function noise(ctx, dst, o) {
  const t0 = o.t || 0, dur = o.dur || .2, s = ctx.createBufferSource();
  s.buffer = noiseBuf(ctx, dur + .05, o.color, o.r, o.hold || 1);
  if (o.rate) { s.playbackRate.value = o.rate[0]; if (o.rate.length > 1) s.playbackRate.setValueCurveAtTime(new Float32Array(o.rate), t0, dur); }
  let n = s;
  for (const fl of (o.f || [])) { const f = filt(ctx, fl[0], fl[1], fl[2] ?? .7, fl[3], t0 + (fl[5] || 0), fl[6] ? dur : (fl[4] || dur), fl[6]); n.connect(f); n = f; }
  const g = shape(ctx.createGain(), t0, dur, o.env || "perc", o.g ?? .4, o.a ?? .004, o.at ?? .5);
  if (o.curve) { g.gain.cancelScheduledValues(t0); g.gain.setValueCurveAtTime(new Float32Array(o.curve.map(v => v * (o.g ?? .4))), t0, dur); }
  n.connect(g); panTo(ctx, g, dst, o.pan); s.start(t0); s.stop(t0 + dur + .05);
}
const smooth = (r, n, lo, hi) => { const k = []; let v = r(); for (let i = 0; i < n; i++) { v = Math.min(1, Math.max(0, v + (r() - .5) * .5)); k.push(lo + (hi - lo) * v); } return k; };

// ---------------------------------------------------------------- engines (each honours dur and pitch)
const E = {
  whoosh: { d: { dur: 1.1, f0: 300, f1: 2400, q: 1.4, at: .55, pan: 1 }, f(c, o, p, r) { const P = p.pitch;
    noise(c, o, { dur: p.dur, color: "pink", r, env: "swell", at: p.at, g: .9, f: [["bandpass", p.f0 * P, p.q, null, p.dur, 0, [p.f0 * P, p.f1 * P, p.f0 * .8 * P]]], pan: p.pan ? [-.85, .85, 0, p.dur] : null });
    noise(c, o, { dur: p.dur, color: "white", r, env: "swell", at: p.at, g: .12, f: [["highpass", 3000 * P]], pan: p.pan ? [-.6, .6, 0, p.dur] : null }); } },
  riser: { d: { dur: 3, f0: 110, f1: 880 }, f(c, o, p, r) { const P = p.pitch;
    noise(c, o, { dur: p.dur, r, env: "rise", g: .5, f: [["highpass", 300, .7, 9000, p.dur]] });
    for (const det of [-9, 0, 9]) tone(c, o, { type: "sawtooth", f: p.f0 * P, f2: p.f1 * P, dur: p.dur, env: "rise", g: .12, det, lp: 500, lp2: 7000 });
    if (p.trem) { const t = p.dur; for (let k = 0; k < t * 10; k++) tone(c, o, { f: 2000 * P, t: k / 10 * (1 - k / (t * 30)), dur: .03, g: .002 + .04 * (k / (t * 10)) }); } } },
  drop: { d: { dur: 2.2, f0: 160, f1: 28 }, f(c, o, p, r) { tone(c, o, { f: p.f0 * p.pitch, f2: p.f1 * p.pitch, dur: p.dur, g: .9, a: .01 }); noise(c, o, { dur: p.dur * .7, color: "brown", r, g: .4, f: [["lowpass", 400, .7, 60]] }); } },
  impact: { d: { dur: 2.2, wet: .25, room: 2.5 }, f(c, o, p, r) { const P = p.pitch;
    tone(c, o, { f: 110 * P, f2: 36 * P, glide: .4, dur: Math.min(1.4, p.dur), g: 1 });
    noise(c, o, { dur: p.dur * .45, color: "brown", r, g: .9, f: [["lowpass", 1400 * P, .7, 160]] });
    noise(c, o, { dur: .09, r, g: .7, f: [["highpass", 2500]] }); } },
  braam: { d: { dur: 4, drive: 3, wet: .3, room: 3 }, f(c, o, p, r) { const P = p.pitch;
    for (const [m, det] of [[1, -14], [1, 0], [1, 13], [2, 7], [.5, 0]]) { const os = c.createOscillator(); os.type = "sawtooth"; os.frequency.value = 55 * m * P; os.detune.value = det;
      const f = c.createBiquadFilter(); f.type = "lowpass"; f.frequency.setValueAtTime(120, 0); f.frequency.exponentialRampToValueAtTime(1900, p.dur * .18); f.frequency.exponentialRampToValueAtTime(300, p.dur);
      const g = shape(c.createGain(), 0, p.dur, "swell", .2, .004, .12); os.connect(f); f.connect(g); g.connect(o); os.start(0); os.stop(p.dur); }
    tone(c, o, { f: 70 * P, f2: 34 * P, dur: 1.2, g: .8 }); } },
  explosion: { d: { dur: 4, wet: .2, room: 3 }, f(c, o, p, r) { const P = p.pitch;
    noise(c, o, { dur: p.dur, color: "brown", r, g: 1, a: .01, f: [["lowpass", 3500 * P, .6, 120, p.dur]] });
    noise(c, o, { dur: p.dur * .3, r, g: .4, f: [["lowpass", 6000, .7, 800]] });
    tone(c, o, { f: 65 * P, f2: 22, dur: 1.6, g: .9 });
    for (let k = 0; k < 30; k++) noise(c, o, { t: r() * p.dur * .45, dur: .01 + r() * .03, r, g: .15 + r() * .3, f: [["highpass", 1500 + r() * 3000]], pan: r() * 1.6 - .8 }); } },
  glass: { d: { dur: 2.2, n: 46, wet: .3, room: 1.4 }, f(c, o, p, r) { const P = p.pitch;
    noise(c, o, { dur: .18, r, g: .8, f: [["highpass", 2200 * P]] });
    tone(c, o, { f: 140 * P, f2: 60, dur: .25, g: .4 });
    for (let k = 0; k < p.n; k++) { const t = r() * r() * p.dur * .65; tone(c, o, { t, f: (2400 + r() * 7000) * P, dur: .04 + r() * .4 * (1 - t / p.dur), g: .05 + r() * .12, pan: r() * 1.8 - .9 }); }
    for (let k = 0; k < p.n / 3; k++) noise(c, o, { t: r() * r() * p.dur * .6, dur: .01 + r() * .025, r, g: .2 * r(), f: [["highpass", 4000]], pan: r() * 1.6 - .8 }); } },
  click: { d: { dur: .12, f: 2200, type: "square", n: 1, gap: .07 }, f(c, o, p, r) { for (let k = 0; k < p.n; k++) { tone(c, o, { t: k * p.gap, type: p.type, f: p.f * p.pitch * (k ? .8 : 1), dur: .035, g: .3 }); noise(c, o, { t: k * p.gap, dur: .015, r, g: .25, f: [["highpass", 3000]] }); } } },
  chime: { d: { dur: 1.4, base: 880, notes: [0, 7], gap: .13, wet: .25, room: 1.5 }, f(c, o, p, r) { p.notes.forEach((n, k) => { const f = p.base * p.pitch * ST(n);
    tone(c, o, { t: k * p.gap, f, dur: p.dur - k * p.gap, g: .35 }); tone(c, o, { t: k * p.gap, f: f * 2.01, dur: (p.dur - k * p.gap) * .5, g: .12 }); tone(c, o, { t: k * p.gap, f: f * 3, dur: .2, g: .05 }); }); } },
  bell: { d: { dur: 4, base: 440, wet: .3, room: 2.5 }, f(c, o, p, r) { [[1, .5, 1], [2.76, .25, .7], [5.4, .12, .45], [8.93, .06, .3], [.5, .2, 1.2]].forEach(([m, g, d]) => tone(c, o, { f: p.base * p.pitch * m, dur: p.dur * d, g, a: .002 })); } },
  laser: { d: { dur: .35, f0: 2400, f1: 160, type: "sawtooth" }, f(c, o, p, r) { tone(c, o, { type: p.type, f: p.f0 * p.pitch, f2: p.f1 * p.pitch, dur: p.dur, g: .35, vib: [30, 60], lp: 6000 }); tone(c, o, { type: "square", f: p.f0 * .5 * p.pitch, f2: p.f1 * .5 * p.pitch, dur: p.dur, g: .12 }); } },
  chip: { d: { dur: .5, notes: [0, 5], base: 988, step: .08, type: "square", glide: 0 }, f(c, o, p, r) { p.notes.forEach((n, k) => { const last = k === p.notes.length - 1, f = p.base * p.pitch * ST(n);
    tone(c, o, { t: k * p.step, type: p.type, f, f2: p.glide ? f * ST(p.glide) : null, dur: last ? Math.max(p.step, p.dur - k * p.step) : p.step, g: .22, env: last ? "perc" : "flat", a: .002 }); }); } },
  crush: { d: { dur: 1, hold: 18, lp: 3000 }, f(c, o, p, r) { noise(c, o, { dur: p.dur, r, hold: Math.round(p.hold / p.pitch), g: .6, f: [["lowpass", p.lp, .7, 200]] }); } },
  rain: { d: { dur: 8, drops: 40, heavy: 1 }, f(c, o, p, r) {
    noise(c, o, { dur: p.dur, color: "pink", r, env: "flat", a: .8, g: .35 * p.heavy, f: [["highpass", 400], ["lowpass", 7000]] });
    for (let k = 0; k < p.dur * p.drops; k++) tone(c, o, { t: r() * p.dur, f: (1500 + r() * 4000) * p.pitch, f2: (900 + r() * 1000) * p.pitch, dur: .01 + r() * .02, g: .03 + r() * .06, pan: r() * 2 - 1 }); } },
  wind: { d: { dur: 8, lo: 180, hi: 900 }, f(c, o, p, r) { const sm = smooth(r, 24, p.lo * p.pitch, p.hi * p.pitch);
    noise(c, o, { dur: p.dur, color: "pink", r, g: .9, curve: smooth(r, 24, .25, 1).map((v, i, a) => v * Math.min(1, i / 2, (a.length - 1 - i) / 2)), f: [["bandpass", sm[0], 2.2, null, p.dur, 0, sm]] });
    noise(c, o, { dur: p.dur, color: "brown", r, env: "flat", a: 1, g: .25, f: [["lowpass", 300]] }); } },
  waves: { d: { dur: 10, period: 5.5 }, f(c, o, p, r) { const n = 64, cv = []; for (let i = 0; i < n; i++) { const t = i / n * p.dur, ph = (t % p.period) / p.period; cv.push(.15 + .85 * Math.pow(Math.sin(Math.PI * Math.min(1, ph * 1.4)), 2) * (i && i < n - 1 ? 1 : 0)); }
    noise(c, o, { dur: p.dur, color: "brown", r, curve: cv, g: .9, f: [["lowpass", 900 * p.pitch]] }); noise(c, o, { dur: p.dur, color: "pink", r, curve: cv.map(v => v * v), g: .25, f: [["highpass", 2500]] }); } },
  fire: { d: { dur: 8, pops: 9 }, f(c, o, p, r) { noise(c, o, { dur: p.dur, color: "brown", r, env: "flat", a: .6, g: .4, f: [["lowpass", 500 * p.pitch]] });
    for (let k = 0; k < p.dur * p.pops; k++) noise(c, o, { t: r() * p.dur, dur: .003 + r() * .02, r, g: .1 + r() * .5, f: [["highpass", 1200 + r() * 4000]], pan: r() * 1.4 - .7 }); } },
  thunder: { d: { dur: 7, wet: .3, room: 3.5 }, f(c, o, p, r) { const cv = []; let v = 1; for (let i = 0; i < 80; i++) { v = v * .94 + (r() < .12 ? r() * .8 : 0); cv.push(i === 79 ? 0 : Math.min(1, v)); }
    noise(c, o, { dur: p.dur, color: "brown", r, curve: cv, g: 1, f: [["lowpass", 420 * p.pitch, .7, 110, p.dur]] }); noise(c, o, { dur: .5, r, g: .5, f: [["lowpass", 3000, .7, 400]] }); } },
  pad: { d: { dur: 10, base: 110, chord: [0, 7, 12, 16], cut: 900, wet: .4, room: 4 }, f(c, o, p, r) { p.chord.forEach(n => [-7, 7].forEach(det => {
    const os = c.createOscillator(); os.type = p.wave || "sawtooth"; os.frequency.value = p.base * p.pitch * ST(n); os.detune.value = det + (r() - .5) * 6;
    const f = c.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = p.cut; const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = .08 + r() * .15; lg.gain.value = p.cut * .5; l.connect(lg); lg.connect(f.frequency);
    const g = shape(c.createGain(), 0, p.dur, "flat", .07, Math.min(2.5, p.dur * .3)); os.connect(f); f.connect(g); g.connect(o); os.start(0); l.start(0); os.stop(p.dur); l.stop(p.dur); })); } },
  heartbeat: { d: { dur: 4, bpm: 68 }, f(c, o, p, r) { for (let t = 0; t < p.dur - .4; t += 60 / p.bpm) { tone(c, o, { t, f: 70 * p.pitch, f2: 40, dur: .16, g: .9 }); tone(c, o, { t: t + .26, f: 60 * p.pitch, f2: 36, dur: .2, g: .6 }); } } },
  steps: { d: { dur: 4, int: .52, surf: 700 }, f(c, o, p, r) { for (let t = .05, k = 0; t < p.dur - .2; t += p.int * (.92 + r() * .16), k++) { const pan = k % 2 ? .25 : -.25;
    noise(c, o, { t, dur: .1, r, g: .5, f: [["bandpass", p.surf * p.pitch * (.85 + r() * .3), 1.1]], pan }); tone(c, o, { t, f: 90 * p.pitch, f2: 50, dur: .09, g: .35, pan }); if (p.crunch) noise(c, o, { t: t + .02, dur: .12, r, g: .25, f: [["highpass", 2500]], pan }); } } },
  knock: { d: { dur: 1.2, n: 3, gap: .17 }, f(c, o, p, r) { for (let k = 0; k < p.n; k++) { const t = k * p.gap * (.95 + r() * .1); noise(c, o, { t, dur: .06, r, g: .7, f: [["bandpass", 1000 * p.pitch, 1.4]] }); tone(c, o, { t, f: 170 * p.pitch, f2: 110, dur: .09, g: .5 }); } } },
  shutter: { d: { dur: .6, speed: .09, wind: 0 }, f(c, o, p, r) { const P = p.pitch;
    noise(c, o, { dur: .025, r, g: .7, f: [["highpass", 2000 * P]] }); tone(c, o, { f: 2600 * P, dur: .012, g: .3 });
    noise(c, o, { t: .005, dur: p.speed + .03, r, env: "swell", at: .3, g: .18, f: [["bandpass", 3200 * P, 1.2]] });
    noise(c, o, { t: p.speed, dur: .03, r, g: .6, f: [["highpass", 1600 * P]] }); tone(c, o, { t: p.speed, f: 1800 * P, dur: .015, g: .25 });
    if (p.wind) for (let k = 0; k < 9; k++) noise(c, o, { t: p.speed + .15 + k * .035, dur: .012, r, g: .3, f: [["bandpass", 2500 * P, 2]] }); } },
  ratchet: { d: { dur: .8, n: 14 }, f(c, o, p, r) { for (let k = 0; k < p.n; k++) noise(c, o, { t: k * (p.dur - .05) / p.n, dur: .014, r, g: .35 + r() * .1, f: [["bandpass", 2400 * p.pitch * (.9 + r() * .2), 2.5]] }); } },
  projector: { d: { dur: 6, fps: 24 }, f(c, o, p, r) { tone(c, o, { type: "sawtooth", f: 50 * p.pitch, dur: p.dur, env: "flat", a: .4, g: .12, lp: 260 });
    for (let t = 0; t < p.dur - .05; t += 1 / p.fps) noise(c, o, { t, dur: .012, r, g: .22 + r() * .05, f: [["bandpass", 1500 * p.pitch, 1.5]] });
    noise(c, o, { dur: p.dur, color: "pink", r, env: "flat", a: .4, g: .05, f: [["highpass", 3000]] }); } },
  motor: { d: { dur: 1.4, f: 85 }, f(c, o, p, r) { tone(c, o, { type: "sawtooth", f: p.f * p.pitch, f2: p.f * 1.08 * p.pitch, dur: p.dur, env: "flat", a: .05, g: .2, lp: 900, vib: [22, 6] }); noise(c, o, { dur: p.dur, r, env: "flat", a: .05, g: .08, f: [["bandpass", 1800, 2]] }); } },
  typing: { d: { dur: 4, rate: 8 }, f(c, o, p, r) { for (let t = .05; t < p.dur - .1; t += (.4 + r() * 1.2) / p.rate) { const space = r() < .1;
    noise(c, o, { t, dur: .03, r, g: .3 + r() * .2, f: [["bandpass", (space ? 1200 : 2400 + r() * 1800) * p.pitch, 1.5]], pan: r() * .6 - .3 }); tone(c, o, { t, f: (space ? 120 : 200) * p.pitch, dur: .03, g: .12 }); } } },
  glitch: { d: { dur: 1.2 }, f(c, o, p, r) { for (let t = 0; t < p.dur - .02;) { const d = .02 + r() * .07, k = r();
    if (k < .4) tone(c, o, { t, type: "square", f: (100 + r() * 2000) * p.pitch, dur: d, g: .25, env: "flat", a: .002 }); else if (k < .75) noise(c, o, { t, dur: d, r, hold: 1 + (r() * 30 | 0), g: .35, env: "flat", a: .002 }); t += d + (r() < .3 ? r() * .05 : 0); } } },
  static: { d: { dur: 3 }, f(c, o, p, r) { noise(c, o, { dur: p.dur, r, env: "flat", a: .05, g: .35, f: [["bandpass", 3500 * p.pitch, .4]] }); for (let k = 0; k < p.dur * 25; k++) noise(c, o, { t: r() * p.dur, dur: .004, r, g: .4 * r(), f: [["highpass", 2000]] }); } },
  revcym: { d: { dur: 2.5 }, f(c, o, p, r) { noise(c, o, { dur: p.dur, r, env: "rise", g: .7, f: [["highpass", 4500 * p.pitch], ["peaking", 8000, 1]] }); tone(c, o, { f: 6400 * p.pitch, dur: p.dur, env: "rise", g: .03 }); } },
  stinger: { d: { dur: 3.5, base: 110, chord: [0, 3, 7, 12, 15], wet: .35, room: 3 }, f(c, o, p, r) { p.chord.forEach(n => { const f = p.base * p.pitch * ST(n);
    tone(c, o, { type: "sawtooth", f, dur: p.dur, g: .12, lp: 3000, lp2: 500 }); tone(c, o, { f: f * 2, dur: p.dur * .6, g: .08 }); });
    tone(c, o, { f: 90 * p.pitch, f2: 45, dur: 1.4, g: .9 }); noise(c, o, { dur: .3, color: "brown", r, g: .6, f: [["lowpass", 900]] }); } },
  drums: { d: { bpm: 96, bars: 2, pat: "k.h.s.h.k.khs.h.", swing: 0 }, f(c, o, p, r) { const st = 60 / p.bpm / 4, n = p.bars * 16;
    for (let i = 0; i < n; i++) { const t = i * st + (i % 2 ? p.swing * st : 0), ch = p.pat[i % p.pat.length];
      if (ch === "k") tone(c, o, { t, f: 150 * p.pitch, f2: 45, glide: .12, dur: .35, g: .95 });
      if (ch === "s") { noise(c, o, { t, dur: .18, r, g: .5, f: [["bandpass", 1900, .8]] }); tone(c, o, { t, f: 210 * p.pitch, f2: 160, dur: .1, g: .3 }); }
      if (ch === "h" || ch === "k" || ch === "s") noise(c, o, { t, dur: ch === "h" ? .05 : .03, r, g: ch === "h" ? .18 : .08, f: [["highpass", 7500]] });
      if (ch === "o") noise(c, o, { t, dur: .3, r, g: .15, f: [["highpass", 6500]] });
      if (ch === "c") { noise(c, o, { t, dur: .12, r, g: .35, f: [["bandpass", 1300, 1.2]] }); noise(c, o, { t: t + .01, dur: .1, r, g: .3, f: [["bandpass", 1500, 1.2]] }); } } } },
  arp: { d: { bpm: 112, bars: 2, base: 220, prog: [[0, 3, 7, 12], [-4, 0, 3, 8], [-2, 2, 5, 10], [-5, -1, 2, 7]], wave: "sawtooth", cut: 2400, wet: .25, room: 2 }, f(c, o, p, r) { const st = 60 / p.bpm / 4, n = p.bars * 16;
    for (let i = 0; i < n; i++) { const ch = p.prog[Math.floor(i / 16 * (p.prog.length / Math.max(1, p.bars / 1))) % p.prog.length] || p.prog[0], note = ch[i % ch.length];
      tone(c, o, { t: i * st, type: p.wave, f: p.base * p.pitch * ST(note), dur: st * 1.8, g: .16, lp: p.cut }); if (i % 16 === 0) tone(c, o, { t: i * st, type: "triangle", f: p.base / 2 * p.pitch * ST(ch[0]), dur: st * 15, g: .22, env: "flat", a: .02 }); } } },
  bass808: { d: { dur: 1.6, f: 55, drive: 2 }, f(c, o, p, r) { tone(c, o, { f: p.f * 1.9 * p.pitch, f2: p.f * p.pitch, glide: .06, dur: p.dur, g: 1, a: .002 }); noise(c, o, { dur: .02, r, g: .3, f: [["highpass", 2000]] }); } },
  bubbles: { d: { dur: 3, n: 18 }, f(c, o, p, r) { for (let k = 0; k < p.n; k++) { const f = (280 + r() * 700) * p.pitch; tone(c, o, { t: r() * (p.dur - .2), f, f2: f * (2 + r()), dur: .05 + r() * .09, g: .2 + r() * .2, pan: r() * 1.6 - .8 }); } } },
  car: { d: { dur: 4, f: 70 }, f(c, o, p, r) { const os = c.createOscillator(); os.type = "sawtooth"; const f = p.f * p.pitch; os.frequency.setValueAtTime(f * 1.15, 0); os.frequency.setValueAtTime(f * 1.15, p.dur * .45); os.frequency.exponentialRampToValueAtTime(f * .82, p.dur * .58); os.frequency.linearRampToValueAtTime(f * .78, p.dur);
    const fl = filt(c, "lowpass", 700), g = shape(c.createGain(), 0, p.dur, "swell", .45, .004, .5); os.connect(fl); fl.connect(g); panTo(c, g, o, [-1, 1, 0, p.dur]); os.start(0); os.stop(p.dur);
    noise(c, o, { dur: p.dur, color: "brown", r, env: "swell", at: .5, g: .5, f: [["lowpass", 900]], pan: [-1, 1, 0, p.dur] }); } },
  computer: { d: { dur: 2, n: 14, wet: .15, room: 1 }, f(c, o, p, r) { let t = 0; for (let k = 0; k < p.n && t < p.dur - .1; k++) { const d = .04 + r() * .1; tone(c, o, { t, type: r() < .5 ? "sine" : "square", f: (500 + r() * 2200) * p.pitch, dur: d, g: .14, env: "flat", a: .003 }); t += d + r() * .05; } } },
  tapestop: { d: { dur: 1.6, base: 220, chord: [0, 4, 7] }, f(c, o, p, r) { p.chord.forEach(n => tone(c, o, { type: "sawtooth", f: p.base * p.pitch * ST(n), f2: 8, glide: p.dur, dur: p.dur, env: "flat", a: .01, g: .14, lp: 3000, lp2: 120 }));
    tone(c, o, { f: 110 * p.pitch, f2: 5, glide: p.dur, dur: p.dur, env: "flat", a: .01, g: .3 }); } },
  vinyl: { d: { dur: 6 }, f(c, o, p, r) { noise(c, o, { dur: p.dur, color: "pink", r, env: "flat", a: .3, g: .06, f: [["bandpass", 3000, .5]] });
    for (let k = 0; k < p.dur * 18; k++) noise(c, o, { t: r() * p.dur, dur: .002 + r() * .004, r, g: .1 + r() * .4 * (r() < .1 ? 2 : 1), f: [["highpass", 1000]] }); tone(c, o, { f: 50, dur: p.dur, env: "flat", a: .3, g: .02 }); } },
  pop: { d: { dur: .12 }, f(c, o, p, r) { tone(c, o, { f: 280 * p.pitch, f2: 1100 * p.pitch, glide: .05, dur: p.dur, g: .6 }); } },
  punch: { d: { dur: .6, swoosh: 1 }, f(c, o, p, r) { const t = p.swoosh ? .14 : 0;
    if (p.swoosh) noise(c, o, { dur: .16, color: "pink", r, env: "swell", at: .8, g: .4, f: [["bandpass", 900, 1.2, 2600, .16]] });
    tone(c, o, { t, f: 150 * p.pitch, f2: 48, dur: .22, g: 1 }); noise(c, o, { t, dur: .12, r, g: .8, f: [["lowpass", 2400 * p.pitch]] }); noise(c, o, { t, dur: .03, r, g: .5, f: [["highpass", 3000]] }); } },
  sword: { d: { dur: 1.6, wet: .25, room: 1.5 }, f(c, o, p, r) { noise(c, o, { dur: .3, color: "pink", r, env: "swell", at: .6, g: .6, f: [["bandpass", 1500 * p.pitch, 1.6, 5000 * p.pitch, .3]], pan: [-.7, .7, 0, .3] });
    [[2200, .25], [3390, .16], [5130, .1], [7020, .06]].forEach(([f, g]) => tone(c, o, { t: .26, f: f * p.pitch, dur: p.dur - .26, g, a: .002 })); noise(c, o, { t: .26, dur: .03, r, g: .5, f: [["highpass", 3000]] }); } },
  siren: { d: { dur: 4, lo: 650, hi: 1300, per: .9 }, f(c, o, p, r) { const n = 200, cv = new Float32Array(n); for (let i = 0; i < n; i++) cv[i] = (p.lo + (p.hi - p.lo) * (.5 - .5 * Math.cos(2 * Math.PI * i / n * p.dur / p.per))) * p.pitch;
    const os = c.createOscillator(); os.type = "triangle"; os.frequency.setValueCurveAtTime(cv, 0, p.dur); const g = shape(c.createGain(), 0, p.dur, "flat", .3, .05); os.connect(g); g.connect(o); os.start(0); os.stop(p.dur); } },
  birds: { d: { dur: 5, n: 7, wet: .25, room: 2 }, f(c, o, p, r) { for (let k = 0; k < p.n; k++) { let t = r() * (p.dur - .6); const f = (2600 + r() * 2400) * p.pitch, m = 2 + (r() * 4 | 0), pan = r() * 1.6 - .8;
    for (let j = 0; j < m; j++) { tone(c, o, { t, f, f2: f * (1.2 + r() * .6), dur: .05 + r() * .06, g: .12, pan }); t += .08 + r() * .05; } } } },
  crickets: { d: { dur: 6, f: 4600 }, f(c, o, p, r) { for (let t = 0; t < p.dur - .3; t += .55 + r() * .15) for (let j = 0; j < 4; j++) tone(c, o, { t: t + j * .028, f: p.f * p.pitch, dur: .02, g: .08, env: "flat", a: .003, pan: .3 });
    for (let t = .2; t < p.dur - .3; t += .7 + r() * .2) for (let j = 0; j < 3; j++) tone(c, o, { t: t + j * .03, f: p.f * 1.07 * p.pitch, dur: .02, g: .05, env: "flat", a: .003, pan: -.4 }); } },
  sparkle: { d: { dur: 2.5, n: 26, wet: .5, room: 2.5 }, f(c, o, p, r) { for (let k = 0; k < p.n; k++) { const t = Math.pow(k / p.n, 1.3) * (p.dur - .4); tone(c, o, { t, f: (2500 + r() * 5000) * p.pitch, dur: .2 + r() * .3, g: .08 + r() * .08, pan: r() * 1.8 - .9 }); }
    noise(c, o, { dur: p.dur * .8, r, env: "swell", at: .3, g: .05, f: [["highpass", 7000]] }); } },
  tick: { d: { dur: 4, int: 1 }, f(c, o, p, r) { for (let t = 0, k = 0; t < p.dur - .05; t += p.int, k++) { noise(c, o, { t, dur: .012, r, g: .5, f: [["bandpass", (k % 2 ? 2600 : 3200) * p.pitch, 3]] }); tone(c, o, { t, f: (k % 2 ? 1800 : 2200) * p.pitch, dur: .02, g: .12 }); } } },
  buzz: { d: { dur: 1.8, on: .4, off: .2 }, f(c, o, p, r) { for (let t = 0; t < p.dur - .1; t += p.on + p.off) tone(c, o, { t, type: "square", f: 150 * p.pitch, dur: p.on, env: "flat", a: .02, g: .25, lp: 320 }); } },
  scratch: { d: { dur: 1 }, f(c, o, p, r) { const cv = []; for (let i = 0; i < 24; i++) cv.push(.3 + 2.4 * Math.abs(Math.sin(i * .9 + r()))); noise(c, o, { dur: p.dur, r, rate: cv, env: "flat", a: .01, g: .5, f: [["bandpass", 1400 * p.pitch, 1.3]] }); } },
  beeps: { d: { dur: 2, f: 2000, on: .12, off: .12 }, f(c, o, p, r) { for (let t = 0; t < p.dur - .05; t += p.on + p.off) tone(c, o, { t, type: "square", f: p.f * p.pitch, dur: p.on, env: "flat", a: .003, g: .18 }); } },
  thud: { d: { dur: 1 }, f(c, o, p, r) { tone(c, o, { f: 90 * p.pitch, f2: 40, dur: .4, g: 1 }); noise(c, o, { dur: .25, color: "brown", r, g: .8, f: [["lowpass", 700 * p.pitch]] }); noise(c, o, { t: .05, dur: .3, r, g: .15, f: [["bandpass", 600, 1]] }); } },
  hum: { d: { dur: 8, f: 60 }, f(c, o, p, r) { [1, 2, 3, 5].forEach((m, k) => tone(c, o, { f: p.f * m * p.pitch, dur: p.dur, env: "flat", a: .3, g: .12 / (k + 1) })); noise(c, o, { dur: p.dur, color: "pink", r, env: "flat", a: .3, g: .04, f: [["bandpass", 2000, .5]] }); } },
};

// ---------------------------------------------------------------- the library (all original, all synthesised)
const L = [];
const add = (cat, name, eng, p = {}, seed = 1) => L.push({ id: (cat + "-" + name).toLowerCase().replace(/[^a-z0-9]+/g, "-"), cat, name, eng, p, seed });
const CATS = ["Whooshes & transitions", "Action & impacts", "Cinematic", "Ambient & nature", "Music", "UI & notifications", "Glass & breaking", "Retro & 8-bit", "Sci-fi", "Foley & everyday", "Film & camera", "Glitch & texture"];
const [WH, AC, CI, AM, MU, UI, GL, RE, SF, FO, FI, GT] = CATS;
// whooshes & transitions
add(WH, "Fast whoosh", "whoosh", { dur: .55 }, 1); add(WH, "Classic whoosh", "whoosh", {}, 2); add(WH, "Slow whoosh", "whoosh", { dur: 2.2, at: .6 }, 3);
add(WH, "Deep whoosh", "whoosh", { pitch: .55, dur: 1.4 }, 4); add(WH, "Airy whoosh", "whoosh", { pitch: 1.6, q: .8 }, 5); add(WH, "Whip pan", "whoosh", { dur: .35, at: .4, f1: 3800 }, 6);
add(WH, "Swish left to right", "whoosh", { dur: .8 }, 7); add(WH, "Heavy pass-by", "whoosh", { dur: 1.6, pitch: .45, wet: .2, room: 2 }, 8); add(WH, "Wind swoosh", "whoosh", { dur: 1.8, q: 3, f0: 200, f1: 1200 }, 9);
add(WH, "Short riser", "riser", { dur: 1.5 }, 10); add(WH, "Long riser", "riser", { dur: 5 }, 11); add(WH, "Tension riser", "riser", { dur: 4, trem: 1, f0: 80, f1: 640 }, 12);
add(WH, "Reverse cymbal", "revcym", {}, 13); add(WH, "Reverse swell", "revcym", { dur: 4, pitch: .7 }, 14); add(WH, "Reversed whoosh", "whoosh", { rev: 1, dur: 1.4 }, 15);
add(WH, "Tape stop", "tapestop", {}, 16); add(WH, "Tape stop (long)", "tapestop", { dur: 2.6, base: 165 }, 17); add(WH, "Sub drop", "drop", {}, 18); add(WH, "Deep sub drop", "drop", { dur: 3.5, f0: 110, f1: 22 }, 19);
add(WH, "Glitch transition", "glitch", { dur: .9 }, 20); add(WH, "Whoosh into hit", "whoosh", { dur: .7, at: .95 }, 21);
// action & impacts
add(AC, "Big impact", "impact", {}, 30); add(AC, "Heavy impact", "impact", { pitch: .7, drive: 2.5, wet: .35, room: 3 }, 31); add(AC, "Tight hit", "impact", { dur: .9, wet: 0 }, 32); add(AC, "Distant boom", "impact", { pitch: .6, tone: .35, wet: .6, room: 4 }, 33);
add(AC, "Punch", "punch", {}, 34); add(AC, "Punch (no swing)", "punch", { swoosh: 0 }, 35); add(AC, "Heavy punch", "punch", { pitch: .75, drive: 2 }, 36); add(AC, "Body fall", "thud", {}, 37); add(AC, "Kick door", "thud", { pitch: 1.3 }, 38);
add(AC, "Explosion", "explosion", {}, 39); add(AC, "Distant explosion", "explosion", { tone: .3, wet: .5, room: 4, dur: 5 }, 40); add(AC, "Small blast", "explosion", { dur: 2, pitch: 1.4 }, 41);
add(AC, "Sword swing", "sword", {}, 42); add(AC, "Blade ring", "sword", { pitch: 1.25, dur: 2.2 }, 43); add(AC, "Car pass-by", "car", {}, 44); add(AC, "Fast car pass", "car", { dur: 2.2, f: 95 }, 45); add(AC, "Truck pass", "car", { dur: 5, f: 48 }, 46);
// cinematic
add(CI, "Braam", "braam", {}, 50); add(CI, "Dark braam", "braam", { pitch: .8, dur: 5 }, 51); add(CI, "Short braam", "braam", { dur: 2 }, 52); add(CI, "Trailer hit", "impact", { pitch: .8, drive: 2, wet: .45, room: 3.5, dur: 3.5 }, 53);
add(CI, "Minor stinger", "stinger", {}, 54); add(CI, "Major stinger", "stinger", { chord: [0, 4, 7, 12, 16], base: 130.8 }, 55); add(CI, "Suspense stinger", "stinger", { chord: [0, 1, 6, 12], base: 98 }, 56);
add(CI, "Heartbeat", "heartbeat", {}, 57); add(CI, "Fast heartbeat", "heartbeat", { bpm: 120 }, 58); add(CI, "Slow-motion boom", "drop", { dur: 4, f0: 90, f1: 18, wet: .4, room: 4 }, 59); add(CI, "Epic riser", "riser", { dur: 6, pitch: .7, wet: .3, room: 3 }, 60);
add(CI, "Dark drone", "pad", { chord: [0, 1, 7], base: 55, cut: 500, dur: 12 }, 61); add(CI, "Tension drone", "pad", { chord: [0, 6, 12], base: 73.4, cut: 700, dur: 10 }, 62);
// ambient & nature
add(AM, "Light rain", "rain", { drops: 20, heavy: .6 }, 70); add(AM, "Heavy rain", "rain", { drops: 70, heavy: 1.6 }, 71); add(AM, "Wind", "wind", {}, 72); add(AM, "Howling wind", "wind", { lo: 300, hi: 1500, dur: 10 }, 73);
add(AM, "Ocean waves", "waves", {}, 74); add(AM, "Gentle waves", "waves", { period: 7, tone: .6, dur: 14 }, 75); add(AM, "Campfire", "fire", {}, 76); add(AM, "Roaring fire", "fire", { pops: 22, pitch: 1.6 }, 77);
add(AM, "Thunder", "thunder", {}, 78); add(AM, "Distant thunder", "thunder", { tone: .4, wet: .5, room: 5, dur: 9 }, 79); add(AM, "Birdsong", "birds", {}, 80); add(AM, "Busy birds", "birds", { n: 16, dur: 6 }, 81);
add(AM, "Night crickets", "crickets", {}, 82); add(AM, "Calm pad", "pad", { chord: [0, 7, 12, 16], dur: 12 }, 83); add(AM, "Dreamy pad", "pad", { chord: [0, 4, 11, 14], base: 130.8, cut: 1400, wet: .55, room: 5, wave: "triangle" }, 84); add(AM, "Room tone", "hum", { f: 50, dur: 10, tone: .4 }, 85);
// music
add(MU, "Lo-fi beat", "drums", { bpm: 84, bars: 4, pat: "k..hs.h.k.kh s.h", swing: .2, tone: .5 }, 90); add(MU, "Boom bap", "drums", { bpm: 92, bars: 4, pat: "k.h.s.hkk.h.s.h." }, 91); add(MU, "Four on the floor", "drums", { bpm: 124, bars: 4, pat: "kohokohokohokoho" }, 92);
add(MU, "Trap hats", "drums", { bpm: 140, bars: 2, pat: "k.hhs.hhhhk.s.hh" }, 93); add(MU, "Clap loop", "drums", { bpm: 110, bars: 2, pat: "k...c...k.k.c..." }, 94); add(MU, "Synthwave arp", "arp", {}, 95);
add(MU, "Dreamy arp", "arp", { wave: "triangle", bpm: 90, base: 330, cut: 1800, wet: .4, room: 3 }, 96); add(MU, "Dark arp", "arp", { prog: [[0, 3, 7, 10], [-2, 1, 5, 8]], base: 147, bpm: 128 }, 97); add(MU, "Happy arp", "arp", { prog: [[0, 4, 7, 12], [5, 9, 12, 17], [7, 11, 14, 19], [0, 4, 7, 12]], wave: "square", cut: 3000, bpm: 120, bars: 4 }, 98);
add(MU, "808 hit", "bass808", {}, 99); add(MU, "Deep 808", "bass808", { f: 41, dur: 2.2, drive: 3 }, 100); add(MU, "Success jingle", "chime", { notes: [0, 4, 7, 12], gap: .11, base: 523, dur: 1.4 }, 101); add(MU, "Sad trombone", "chip", { type: "sawtooth", base: 233, notes: [0, -1, -2, -3], step: .35, dur: 2.2, glide: -1 }, 102);
// ui & notifications
add(UI, "Click", "click", {}, 110); add(UI, "Soft click", "click", { type: "sine", f: 1400, tone: .5 }, 111); add(UI, "Double click", "click", { n: 2 }, 112); add(UI, "Toggle", "click", { n: 2, gap: .05, f: 1600, type: "triangle" }, 113);
add(UI, "Notification", "chime", {}, 114); add(UI, "Message ping", "chime", { notes: [0, 12], gap: .08, base: 1046, dur: .9 }, 115); add(UI, "Gentle alert", "chime", { notes: [0, 4, 7], base: 660 }, 116); add(UI, "Success", "chime", { notes: [0, 7, 12], gap: .09, base: 784 }, 117);
add(UI, "Error", "chip", { type: "square", base: 330, notes: [0, -6], step: .12, dur: .4 }, 118); add(UI, "Pop", "pop", {}, 119); add(UI, "Bubble pop", "pop", { pitch: 1.6 }, 120); add(UI, "Swipe", "whoosh", { dur: .25, pitch: 2.2, pan: 0 }, 121);
add(UI, "Elevator ding", "bell", { base: 1318, dur: 2.5 }, 122); add(UI, "Phone vibrate", "buzz", {}, 123); add(UI, "Alarm beeps", "beeps", {}, 124); add(UI, "Countdown beep", "beeps", { f: 880, on: .15, off: .85, dur: 4 }, 125);
// glass & breaking
add(GL, "Glass break", "glass", {}, 130); add(GL, "Window smash", "glass", { n: 90, pitch: .8, dur: 3 }, 131); add(GL, "Bottle break", "glass", { n: 30, pitch: 1.2, dur: 1.5 }, 132); add(GL, "Wine glass shatter", "glass", { n: 50, pitch: 1.5 }, 133);
add(GL, "Glass tinkle", "glass", { n: 20, pitch: 1.8, dur: 1.6, wet: .4 }, 134); add(GL, "Ice crack", "glass", { n: 18, pitch: .6, dur: 1.2, tone: .6 }, 135); add(GL, "Plate smash", "glass", { n: 40, pitch: .7, dur: 1.6, wet: .15 }, 136);
// retro & 8-bit
add(RE, "Coin", "chip", {}, 140); add(RE, "Jump", "chip", { notes: [0], base: 300, glide: 19, dur: .22, step: .22 }, 141); add(RE, "Power-up", "chip", { notes: [0, 4, 7, 12, 16, 19, 24], base: 392, step: .05, dur: .5 }, 142);
add(RE, "Level up", "chip", { notes: [0, 4, 7, 12, 7, 12, 16, 24], base: 523, step: .07, dur: .9 }, 143); add(RE, "Game over", "chip", { notes: [7, 4, 0, -5], base: 392, step: .22, dur: 1.4, type: "triangle" }, 144); add(RE, "Hurt", "chip", { notes: [0, -5], base: 220, step: .06, dur: .25, glide: -12 }, 145);
add(RE, "8-bit explosion", "crush", {}, 146); add(RE, "8-bit laser", "laser", { type: "square", dur: .25 }, 147); add(RE, "Menu blip", "chip", { notes: [0], base: 1318, dur: .06, step: .06 }, 148); add(RE, "Select", "chip", { notes: [0, 7], base: 880, step: .05, dur: .15 }, 149);
// sci-fi
add(SF, "Laser zap", "laser", {}, 150); add(SF, "Blaster", "laser", { dur: .5, f0: 1600, f1: 90 }, 151); add(SF, "Computer beeps", "computer", {}, 152); add(SF, "Data stream", "computer", { n: 40, dur: 3 }, 153);
add(SF, "Teleport", "riser", { dur: 1.4, f0: 220, f1: 3500, wet: .4, room: 2 }, 154); add(SF, "Power down", "tapestop", { base: 440, chord: [0, 7], dur: 2 }, 155); add(SF, "Force field", "hum", { f: 110, dur: 5 }, 156);
add(SF, "Alien signal", "siren", { lo: 900, hi: 2400, per: .2, dur: 3 }, 157); add(SF, "Spaceship drone", "pad", { chord: [0, 7], base: 41, cut: 400, dur: 10 }, 158); add(SF, "Magic sparkle", "sparkle", {}, 159);
// foley & everyday
add(FO, "Footsteps", "steps", {}, 170); add(FO, "Footsteps on gravel", "steps", { crunch: 1, surf: 1200 }, 171); add(FO, "Running", "steps", { int: .28, dur: 3 }, 172); add(FO, "Door knock", "knock", {}, 173); add(FO, "Heavy knock", "knock", { pitch: .7, n: 4 }, 174);
add(FO, "Typing", "typing", {}, 175); add(FO, "Fast typing", "typing", { rate: 16 }, 176); add(FO, "Clock ticking", "tick", {}, 177); add(FO, "Bubbles", "bubbles", {}, 178); add(FO, "Underwater bubbles", "bubbles", { n: 40, tone: .4, dur: 4 }, 179);
add(FO, "Siren", "siren", {}, 180); add(FO, "Wailing siren", "siren", { per: 3, dur: 6 }, 181); add(FO, "Fridge hum", "hum", {}, 182);
// film & camera
add(FI, "Shutter click", "shutter", {}, 190); add(FI, "Slow shutter", "shutter", { speed: .35, dur: .9 }, 191); add(FI, "Shutter and wind-on", "shutter", { wind: 1, dur: .9 }, 192); add(FI, "Film advance", "ratchet", {}, 193); add(FI, "Film rewind", "ratchet", { n: 40, dur: 2.5, pitch: 1.3 }, 194);
add(FI, "Film projector", "projector", {}, 195); add(FI, "Super 8 projector", "projector", { fps: 18, pitch: 1.3 }, 196); add(FI, "Instant camera eject", "motor", {}, 197); add(FI, "Camcorder zoom", "motor", { f: 140, dur: 2, tone: .5 }, 198); add(FI, "Flash charge", "riser", { dur: 1.8, f0: 900, f1: 6000, pitch: 1 }, 199);
// glitch & texture
add(GT, "Digital glitch", "glitch", {}, 210); add(GT, "Long glitch", "glitch", { dur: 3 }, 211); add(GT, "TV static", "static", {}, 212); add(GT, "Vinyl crackle", "vinyl", {}, 213); add(GT, "Record scratch", "scratch", {}, 214);
add(GT, "Bitcrush noise", "crush", { hold: 40, dur: 2, lp: 6000 }, 215); add(GT, "Mains hum", "hum", { f: 50, dur: 5 }, 216); add(GT, "Radio tuning", "scratch", { dur: 2.5, pitch: 2 }, 217);

// ---------------------------------------------------------------- rendering
function impulse(ctx, secs) { const n = Math.ceil(secs * SR), b = ctx.createBuffer(2, n, SR); for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); let s = 99 + ch; for (let i = 0; i < n; i++) { s = (s * 1664525 + 1013904223) >>> 0; d[i] = (s / 2147483648 - 1) * Math.pow(1 - i / n, 3); } } return b; }
const cache = new Map();
const specKey = s => s.eng + JSON.stringify(s.p) + s.seed;
async function render(spec) {
  const k = specKey(spec); if (cache.has(k)) return cache.get(k);
  const en = E[spec.eng], p = Object.assign({ pitch: 1, wet: 0, room: 1.5, tone: 1, drive: 0, rev: 0 }, en.d, spec.p);
  if (p.dur == null) p.dur = (p.bars || 2) * 4 * 60 / (p.bpm || 100);
  if (p.durMul) p.dur *= p.durMul;
  const total = p.dur + (p.wet > 0 ? Math.min(3, p.room) : .05);
  const ctx = new OfflineAudioContext(2, Math.ceil(total * SR), SR);
  const inp = ctx.createGain(), lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = Math.min(20000, 20000 * Math.pow(p.tone, 2.2)); inp.connect(lp);
  let last = lp;
  if (p.drive > 0) { const ws = ctx.createWaveShaper(), n = 2048, cv = new Float32Array(n), k2 = p.drive * 3; for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1; cv[i] = Math.tanh(k2 * x) / Math.tanh(k2); } ws.curve = cv; ws.oversample = "2x"; last.connect(ws); last = ws; }
  const dry = ctx.createGain(); dry.gain.value = 1 - p.wet * .5; last.connect(dry); dry.connect(ctx.destination);
  if (p.wet > 0) { const cv = ctx.createConvolver(); cv.buffer = impulse(ctx, p.room); const wg = ctx.createGain(); wg.gain.value = p.wet; last.connect(cv); cv.connect(wg); wg.connect(ctx.destination); }
  en.f(ctx, inp, p, rng(spec.seed));
  const buf = await ctx.startRendering();
  let peak = 1e-6; for (let ch = 0; ch < 2; ch++) { const d = buf.getChannelData(ch); for (let i = 0; i < d.length; i++) { const a = Math.abs(d[i]); if (a > peak) peak = a; } }
  const gain = .89 / peak, fade = Math.min(buf.length, Math.round(SR * .015));
  for (let ch = 0; ch < 2; ch++) { const d = buf.getChannelData(ch); for (let i = 0; i < d.length; i++) d[i] *= gain; for (let i = 0; i < fade; i++) d[d.length - 1 - i] *= i / fade; if (p.rev) d.reverse(); }
  cache.set(k, buf); if (cache.size > 80) cache.delete(cache.keys().next().value);
  return buf;
}
function wav(buf) {
  const ch = buf.numberOfChannels, n = buf.length, out = new Uint8Array(44 + n * ch * 2), v = new DataView(out.buffer);
  const w = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, "RIFF"); v.setUint32(4, 36 + n * ch * 2, true); w(8, "WAVE"); w(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, ch, true); v.setUint32(24, SR, true); v.setUint32(28, SR * ch * 2, true); v.setUint16(32, ch * 2, true); v.setUint16(34, 16, true); w(36, "data"); v.setUint32(40, n * ch * 2, true);
  const data = [...Array(ch)].map((_, c) => buf.getChannelData(c)); let o = 44;
  for (let i = 0; i < n; i++) for (let c = 0; c < ch; c++) { const s = Math.max(-1, Math.min(1, data[c][i])); v.setInt16(o, s < 0 ? s * 32768 : s * 32767, true); o += 2; }
  return out;
}
let AC_ = null, playing = null;
async function play(spec, btn) {
  if (!AC_) AC_ = new (window.AudioContext || window.webkitAudioContext)();
  await AC_.resume();
  if (playing) { const was = playing; stop(); if (was.btn === btn) return; }
  btn && btn.classList.add("busy");
  const buf = await render(spec); btn && btn.classList.remove("busy");
  const s = AC_.createBufferSource(); s.buffer = buf; s.connect(AC_.destination); s.start();
  playing = { s, btn }; if (btn) { btn.innerHTML = I("stop"); btn.setAttribute("aria-pressed", "true"); }
  s.onended = () => { if (playing && playing.s === s) stop(); };
  drawWave(btn && btn.closest("[data-k]") && btn.closest("[data-k]").querySelector("canvas"), buf);
}
function stop() { if (!playing) return; try { playing.s.stop(); } catch {} if (playing.btn) { playing.btn.innerHTML = I("play"); playing.btn.setAttribute("aria-pressed", "false"); } playing = null; }
function drawWave(cv, buf) { if (!cv || !buf) return; const g = cv.getContext("2d"), W = cv.width, H = cv.height, d = buf.getChannelData(0), step = Math.max(1, Math.floor(d.length / W)); g.clearRect(0, 0, W, H); g.fillStyle = "#e3262b";
  for (let x = 0; x < W; x++) { let m = 0; for (let i = x * step; i < (x + 1) * step && i < d.length; i += 4) m = Math.max(m, Math.abs(d[i])); const h = Math.max(1, m * H * .92); g.fillRect(x, (H - h) / 2, 1, h); } }
const durOf = s => { const en = E[s.eng], p = Object.assign({}, en.d, s.p); let d = p.dur != null ? p.dur : (p.bars || 2) * 4 * 60 / (p.bpm || 100); return d * (p.durMul || 1) + ((p.wet ?? en.d.wet ?? 0) > 0 ? Math.min(3, p.room ?? en.d.room ?? 1.5) : 0); };
const safe = n => n.replace(/&/g, "and").replace(/[^A-Za-z0-9 ._-]/g, "").replace(/\s+/g, " ").trim();

// ---------------------------------------------------------------- the designer: plain words -> variations
const NUMW = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20, couple: 2, few: 3, dozen: 12, handful: 5 };
const KINDS = [
  [/glass|shatter|smash|break/, ["glass"], "Glass break"], [/whoosh|swoosh|swish|swipe|whip/, ["whoosh"], "Whoosh"], [/transition/, ["whoosh", "riser", "revcym", "tapestop", "glitch", "drop"], "Transition"],
  [/riser|build ?up|tension|uplifter/, ["riser"], "Riser"], [/impact|hit\b|hits\b|boom|slam/, ["impact"], "Impact"], [/explo|blast|detonat/, ["explosion"], "Explosion"], [/braam|horn|trailer/, ["braam"], "Braam"],
  [/sub ?drop|drop|downlifter/, ["drop"], "Sub drop"], [/laser|zap|blaster|pew/, ["laser"], "Laser"], [/coin|pick ?up/, ["chip:coin"], "Coin"], [/jump/, ["chip:jump"], "Jump"], [/power ?up|level ?up/, ["chip:power"], "Power-up"],
  [/8 ?-?bit|retro|arcade|chiptune|game/, ["chip:coin", "chip:jump", "chip:power", "crush", "laser"], "8-bit"], [/click|tap|button/, ["click"], "Click"], [/notif|chime|alert|message|ping/, ["chime"], "Notification"],
  [/\bbells?\b|\bding/, ["bell"], "Bell"], [/rain|drizzle|downpour/, ["rain"], "Rain"], [/wind|breeze|gust/, ["wind"], "Wind"], [/ocean|waves?\b|\bsea\b|beach|surf/, ["waves"], "Waves"], [/fire|crackl|campfire|flame/, ["fire"], "Fire"],
  [/thunder|storm/, ["thunder"], "Thunder"], [/drone|pad|ambien|atmos|soundscape/, ["pad"], "Drone"], [/heart ?beat/, ["heartbeat"], "Heartbeat"], [/foot ?steps?|walking|running/, ["steps"], "Footsteps"], [/knock|door/, ["knock"], "Knock"],
  [/shutter|camera click/, ["shutter"], "Shutter"], [/film (advance|wind)|ratchet|rewind/, ["ratchet"], "Film advance"], [/projector/, ["projector"], "Projector"], [/typing|keyboard|typewriter/, ["typing"], "Typing"],
  [/glitch|corrupt|digital error/, ["glitch"], "Glitch"], [/static|\btv\b|white noise/, ["static"], "Static"], [/reverse|cymbal|swell/, ["revcym"], "Reverse swell"], [/sting(er)?|dramatic|reveal/, ["stinger"], "Stinger"],
  [/drum|beat\b|beats\b|loop|groove/, ["drums"], "Drum loop"], [/arp|synth|melody|music/, ["arp"], "Arp"], [/808|bass hit|bass/, ["bass808"], "808"], [/bubble|underwater/, ["bubbles"], "Bubbles"], [/\bcar\b|engine|vehicle|pass ?by|truck/, ["car"], "Pass-by"],
  [/computer|sci ?-?fi|robot|beep|data/, ["computer"], "Computer"], [/tape ?stop|slow ?down|power ?down/, ["tapestop"], "Tape stop"], [/vinyl|crackle/, ["vinyl"], "Vinyl"], [/scratch/, ["scratch"], "Scratch"], [/\bpops?\b/, ["pop"], "Pop"],
  [/punch|fight|kick|smack/, ["punch"], "Punch"], [/sword|blade|slash|metal/, ["sword"], "Sword"], [/siren|police|ambulance/, ["siren"], "Siren"], [/bird|chirp/, ["birds"], "Birds"], [/cricket|night/, ["crickets"], "Crickets"],
  [/magic|sparkle|fairy|twinkle|shimmer/, ["sparkle"], "Sparkle"], [/clock|tick/, ["tick"], "Ticking"], [/vibrat|buzz/, ["buzz"], "Buzz"], [/success|win|correct|reward/, ["chime:success"], "Success"], [/error|wrong|fail|denied/, ["chip:error"], "Error"],
  [/thud|fall|body/, ["thud"], "Thud"], [/hum|electric/, ["hum"], "Hum"],
];
const PRESET = { "chip:coin": ["chip", {}], "chip:jump": ["chip", { notes: [0], base: 300, glide: 19, dur: .22, step: .22 }], "chip:power": ["chip", { notes: [0, 4, 7, 12, 16, 19], base: 392, step: .05 }], "chip:error": ["chip", { base: 330, notes: [0, -6], step: .12, dur: .4 }], "chime:success": ["chime", { notes: [0, 7, 12], gap: .09, base: 784 }] };
function mods(t) { const m = {};
  if (/\b(short|quick|fast|snappy|tiny)\b/.test(t)) m.durMul = .6; if (/\b(long|slow|epic|extended)\b/.test(t)) m.durMul = 1.7;
  if (/\b(deep|low|heavy|big|huge|massive|bass(y)?)\b/.test(t)) { m.pitch = .65; m.drive = 1.5; } if (/\b(high|bright|small|light|little|thin)\b/.test(t)) m.pitch = 1.45;
  if (/\b(distant|far|echo(ey|y)?|reverb|hall|cave|cathedral|big room|spacious)\b/.test(t)) { m.wet = .55; m.room = 3.2; } if (/\b(dry|close|tight|clean)\b/.test(t)) m.wet = 0;
  if (/\brevers(e|ed)\b/.test(t)) m.rev = 1; if (/\b(soft|gentle|subtle|quiet|muffled|warm)\b/.test(t)) m.tone = .55; if (/\b(crunchy|distorted|gritty|dirty|aggressive)\b/.test(t)) m.drive = 4; if (/\blo-?fi\b/.test(t)) m.tone = .4;
  return m; }
function design(text) {
  const t = " " + text.toLowerCase() + " ";
  const kinds = []; for (const k of KINDS) if (k[0].test(t)) kinds.push(k);
  if (!kinds.length) return { error: `I couldn't tell which kind of sound you want. Try "make 5 different glass breaking sound effects", "a library of whooshes and transitions", "3 deep impacts" or "8-bit coins".` };
  let n = null; const dm = t.match(/\b(\d{1,2})\b/); if (dm) n = +dm[1]; else for (const [w, v] of Object.entries(NUMW)) if (new RegExp("\\b(a )?" + w + "\\b").test(t)) { n = v; break; }
  const library = /\b(library|pack|collection|set|bunch|lots|loads|kit|bank)\b/.test(t);
  if (!n) n = library ? Math.min(24, kinds.length * 6) : 4; n = Math.max(1, Math.min(30, n));
  const engs = [...new Set(kinds.flatMap(k => k[1]))], label = kinds.map(k => k[2]), m = mods(t), out = [];
  const base = Date.now() % 100000;
  for (let i = 0; i < n; i++) {
    const key = engs[i % engs.length], [eng, pre] = PRESET[key] || [key, {}], r = rng(base + i * 977), d = E[eng].d, p = Object.assign({}, pre);
    for (const [k, v] of Object.entries(Object.assign({}, d, pre))) if (typeof v === "number" && !["bars", "n"].includes(k) && k !== "pan") p[k] = +(v * (1 + (r() - .5) * .4)).toFixed(3);
    Object.assign(p, m); if (m.pitch) p.pitch = +(m.pitch * (1 + (r() - .5) * .2)).toFixed(3); else p.pitch = +(1 + (r() - .5) * .3).toFixed(3);
    const kname = (KINDS.find(k => k[1].includes(key)) || kinds[0])[2];
    out.push({ id: "d-" + base + "-" + i, cat: "My designs/" + safe(text).slice(0, 40), name: `${kname} ${String(i + 1).padStart(2, "0")}`, eng, p, seed: base + i * 31 });
  }
  return { list: out, label: label.join(" + "), mods: Object.keys(m) };
}

// ---------------------------------------------------------------- UI
const wrap = $("soundsWrap");
wrap.innerHTML = `<div class="roomhead"><h2><span class="h2i b">${I("wave")}</span>Sound lab</h2><button class="btn blue basketbtn" id="sfxBasketBtn" type="button">${I("basket")} Sound basket <b id="sfxCount">0</b></button></div>
  <p class="lead-p">${L.length} sound effects for your edits, every one synthesised by code right here in your browser: no samples, nothing to license. Play any of them, download it as a WAV, or fill the sound basket and check out one zip filed into folders by category.</p>
  <div class="sfxdesign"><h3>${I("wand")} Sound designer</h3><p class="note">Describe what you need. The designer builds new variations from the same synths: say how many, what kind, and how it should feel (deep, short, distant, reversed, lo-fi, crunchy…).</p>
    <form class="prompt" id="sfxForm"><input id="sfxPrompt" placeholder="make 5 different glass breaking sound effects" aria-label="Describe the sounds"><button class="btn" type="submit">${I("wand")} Make them</button></form>
    <div class="chips" id="sfxIdeas">${["make 5 different glass breaking sound effects", "make a library of whooshes and transition sound fx", "3 deep distant impacts", "6 short 8-bit coins and jumps", "4 reversed swells", "a pack of lo-fi drum loops", "5 sci-fi computer beeps", "3 long epic risers"].map(t => `<button type="button" class="mini" data-idea="${esc(t)}">${esc(t)}</button>`).join("")}</div>
    <div id="sfxOut"></div></div>
  <div class="bar"><input class="search" id="sfxQ" type="search" placeholder="Search: whoosh, rain, glitch, shutter, 8-bit…" aria-label="Search sounds"><span class="count" id="sfxCountLib"></span></div>
  <div class="cats" id="sfxCats" role="group" aria-label="Category"></div>
  <div class="row" style="margin:6px 0 10px"><button type="button" class="btn ghost small" id="sfxAddCat">${I("plus")} Add this category to the basket</button><span class="note" id="sfxMsg"></span></div>
  <div class="sfxlist" id="sfxList"></div>
  <aside class="basket" id="sfxBasket" hidden><div class="bhead"><h3>${I("basket")} Sound basket</h3><button class="mini" id="sfxBasketClose" type="button" aria-label="Close">${I("x")}</button></div><ol id="sfxBasketList"></ol>
    <p class="note">Checkout makes one zip with a folder per category (Action, Ambient, Music…) and a WAV for every sound, 44.1 kHz stereo.</p>
    <div class="row"><button class="btn" id="sfxCheckout" type="button">${I("download")} Checkout (zip)</button><button class="btn ghost" id="sfxEmpty" type="button">Empty basket</button></div><progress id="sfxProg" max="1" value="0" hidden style="width:100%"></progress><p class="note" id="sfxBMsg"></p></aside>`;
let cat = "all", q = "", DL = null; window.claude?.use?.("downloads").then(d => DL = d).catch(() => {});
async function save(name, data, el) { if (!DL) { el.textContent = "Downloading isn't available in this view. Open the page on claude.ai."; return false; } try { await DL.save({ filename: name, data }); el.textContent = "Saved " + name + "."; return true; } catch { el.textContent = "Download cancelled."; return false; } }
const designed = new Map(); // id -> spec, for designer results
const BK = "fsl-sfxbasket"; let basket = []; try { basket = JSON.parse(localStorage.getItem(BK) || "[]"); } catch {}
const inB = id => basket.some(b => b.id === id);
const specById = id => L.find(x => x.id === id) || designed.get(id) || basket.find(b => b.id === id);
const row = s => `<div class="sfx" data-k="${esc(s.id)}"><button type="button" class="mini playb" data-play="${esc(s.id)}" aria-label="Play ${esc(s.name)}" aria-pressed="false">${I("play")}</button>
  <div class="sfxname"><b>${esc(s.name)}</b><small>${esc(/^My designs/.test(s.cat) ? "Your design" : s.cat)} · ${durOf(s).toFixed(1)} s</small></div><canvas width="160" height="34" aria-hidden="true"></canvas>
  <button type="button" class="mini" data-dl="${esc(s.id)}" title="Download WAV">${I("download")}<span> WAV</span></button><button type="button" class="mini addb ${inB(s.id) ? "in" : ""}" data-add="${esc(s.id)}" title="Add to the sound basket">${inB(s.id) ? "✓" : "+"}</button></div>`;
function renderCats() { const n = c => L.filter(s => s.cat === c).length; $("sfxCats").innerHTML = [["all", `All (${L.length})`], ...CATS.map(c => [c, `${c} (${n(c)})`])].map(([id, t]) => `<button class="seg" data-cat="${esc(id)}" aria-pressed="${id === cat}">${esc(t)}</button>`).join(""); $("sfxAddCat").hidden = cat === "all"; }
const waveObs = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { waveObs.unobserve(e.target); wq.push(e.target); wpump(); } }), { rootMargin: "200px" });
const wq = []; let wbusy = false;
async function wpump() { if (wbusy) return; wbusy = true; while (wq.length) { const cv = wq.shift(), r = cv.closest("[data-k]"); if (!cv.isConnected || !r) continue; try { drawWave(cv, await render(specById(r.dataset.k))); } catch (e) { console.warn(e); } await new Promise(z => setTimeout(z, 0)); } wbusy = false; }
function renderList() {
  const w = q.toLowerCase().split(/\s+/).filter(Boolean), list = L.filter(s => (cat === "all" || s.cat === cat) && w.every(x => (s.name + " " + s.cat + " " + s.eng).toLowerCase().includes(x)));
  $("sfxCountLib").textContent = `${list.length} of ${L.length} sounds`;
  $("sfxList").innerHTML = list.map(row).join("") || `<p class="note">No sounds match. Try the designer above.</p>`;
  $("sfxList").querySelectorAll("canvas").forEach(c => waveObs.observe(c));
}
function saveB() { try { localStorage.setItem(BK, JSON.stringify(basket)); } catch {} $("sfxCount").textContent = basket.length; $("sfxBasketBtn").classList.toggle("has", basket.length > 0); renderB(); }
function renderB() { $("sfxBasketList").innerHTML = basket.length ? basket.map(s => `<li><span>${esc(s.name)} <small class="note">${esc(s.cat.replace(/^My designs\//, "Designed: "))}</small></span><button class="mini" data-unb="${esc(s.id)}" aria-label="Remove">×</button></li>`).join("") : `<li class="note">Empty. Tap + on any sound.</li>`; }
function toggleB(id) { const s = specById(id); if (!s) return; basket = inB(id) ? basket.filter(b => b.id !== id) : [...basket, { id: s.id, cat: s.cat, name: s.name, eng: s.eng, p: s.p, seed: s.seed }]; saveB();
  document.querySelectorAll(`[data-add="${CSS.escape(id)}"]`).forEach(b => { b.classList.toggle("in", inB(id)); b.textContent = inB(id) ? "✓" : "+"; });
  $("sfxBasketBtn").animate([{ transform: "scale(1)" }, { transform: "scale(1.15)" }, { transform: "scale(1)" }], { duration: 300 }); }
document.addEventListener("click", async e => {
  if (!e.target.closest("#sounds")) return;
  const pb = e.target.closest("[data-play]"); if (pb) { play(specById(pb.dataset.play), pb); return; }
  const db = e.target.closest("[data-dl]"); if (db) { const s = specById(db.dataset.dl), el = db.closest("#sfxOut") ? $("sfxDMsg") || $("sfxMsg") : $("sfxMsg"); el.textContent = "Rendering…"; await save(safe(s.name) + ".wav", new Blob([wav(await render(s))], { type: "audio/wav" }), el); return; }
  const ab = e.target.closest("[data-add]"); if (ab) { toggleB(ab.dataset.add); return; }
  const ub = e.target.closest("[data-unb]"); if (ub) { toggleB(ub.dataset.unb); return; }
  const cb = e.target.closest("[data-cat]"); if (cb && cb.closest("#sfxCats")) { cat = cb.dataset.cat; renderCats(); renderList(); return; }
  const ib = e.target.closest("[data-idea]"); if (ib && ib.closest("#sfxIdeas")) { runDesign(ib.dataset.idea); return; }
});
$("sfxQ").addEventListener("input", e => { q = e.target.value; renderList(); });
$("sfxAddCat").onclick = () => { const list = L.filter(s => s.cat === cat && !inB(s.id)); list.forEach(s => basket.push({ id: s.id, cat: s.cat, name: s.name, eng: s.eng, p: s.p, seed: s.seed })); saveB(); renderList(); $("sfxMsg").textContent = `Added ${list.length} sounds from ${cat}.`; };
$("sfxBasketBtn").onclick = () => { $("sfxBasket").hidden = !$("sfxBasket").hidden; renderB(); };
$("sfxBasketClose").onclick = () => $("sfxBasket").hidden = true;
$("sfxEmpty").onclick = () => { basket = []; saveB(); renderList(); const o = $("sfxOut"); o && o.querySelectorAll("[data-add]").forEach(b => { b.classList.remove("in"); b.textContent = "+"; }); };
$("sfxCheckout").onclick = async () => {
  if (!basket.length) { $("sfxBMsg").textContent = "Your sound basket is empty."; return; }
  const prog = $("sfxProg"); prog.hidden = false; const files = [], used = new Set();
  for (let i = 0; i < basket.length; i++) { const s = basket[i]; $("sfxBMsg").textContent = `Rendering ${i + 1} of ${basket.length}: ${s.name}`; prog.value = i / basket.length;
    const folder = s.cat.split("/").map(safe).join("/"); let nm = `Film Stock Lab Sounds/${folder}/${safe(s.name)}.wav`, k = 2; while (used.has(nm)) nm = `Film Stock Lab Sounds/${folder}/${safe(s.name)} ${k++}.wav`; used.add(nm);
    files.push({ name: nm, data: wav(await render(s)) }); await new Promise(r => setTimeout(r, 0)); }
  const cats = [...new Set(basket.map(s => s.cat))];
  files.push({ name: "Film Stock Lab Sounds/READ ME.txt", data: `FILM STOCK LAB SOUNDS (${basket.length} sounds)\n\nEvery sound was synthesised by code in your browser (Web Audio), so there are no samples and nothing to license: use them in anything.\nFormat: WAV, 44.1 kHz, 16-bit stereo, peaks at about -1 dB.\n\nFolders:\n` + cats.map(c => `- ${c}: ${basket.filter(s => s.cat === c).map(s => s.name).join(", ")}`).join("\n") + `\n\nDaVinci Resolve: drag the folder into the Media Pool, or Fairlight > Sound Library > add this folder.\n` });
  prog.value = 1; $("sfxBMsg").textContent = "Zipping…"; await new Promise(r => setTimeout(r, 20));
  await save(`Film Stock Lab sounds (${basket.length}).zip`, new Blob([FSLPowerGrade.zip(files)], { type: "application/zip" }), $("sfxBMsg")); prog.hidden = true;
};
async function runDesign(text) {
  const r = design(text), out = $("sfxOut");
  if (r.error) { out.innerHTML = `<p class="note">${esc(r.error)}</p>`; return; }
  r.list.forEach(s => designed.set(s.id, s));
  out.innerHTML = `<div class="sfxres"><div class="row"><b style="flex:1">${r.list.length} new ${esc(r.label.toLowerCase())} sound${r.list.length > 1 ? "s" : ""}${r.mods.length ? ` <span class="note">(${esc(r.mods.map(m => ({ durMul: "length", pitch: "pitch", drive: "grit", wet: "space", room: "space", rev: "reversed", tone: "tone" })[m]).filter((v, i, a) => a.indexOf(v) === i).join(", "))} from your words)</span>` : ""}</b>
    <button type="button" class="btn small" id="sfxAddAll">${I("plus")} Add all to basket</button><button type="button" class="btn ghost small" id="sfxZipAll">${I("download")} Download all (zip)</button><button type="button" class="btn ghost small" id="sfxAgain">${I("reset")} Make new ones</button></div>
    <div class="sfxlist">${r.list.map(row).join("")}</div><p class="note" id="sfxDMsg"></p></div>`;
  out.querySelectorAll("canvas").forEach(c => waveObs.observe(c));
  $("sfxAddAll").onclick = () => { r.list.forEach(s => { if (!inB(s.id)) basket.push({ id: s.id, cat: s.cat, name: s.name, eng: s.eng, p: s.p, seed: s.seed }); }); saveB(); out.querySelectorAll("[data-add]").forEach(b => { b.classList.add("in"); b.textContent = "✓"; }); $("sfxDMsg").textContent = `Added ${r.list.length} to the basket, filed under "${r.list[0].cat.split("/")[1]}".`; };
  $("sfxZipAll").onclick = async () => { const files = []; for (const s of r.list) { $("sfxDMsg").textContent = `Rendering ${s.name}…`; files.push({ name: `${safe(text).slice(0, 40)}/${safe(s.name)}.wav`, data: wav(await render(s)) }); }
    await save(`${safe(text).slice(0, 40)}.zip`, new Blob([FSLPowerGrade.zip(files)], { type: "application/zip" }), $("sfxDMsg")); };
  $("sfxAgain").onclick = () => runDesign(text);
  play(r.list[0], out.querySelector("[data-play]")).catch(() => {});
}
$("sfxForm").addEventListener("submit", e => { e.preventDefault(); const v = $("sfxPrompt").value.trim(); if (!v) return; runDesign(v); $("sfxPrompt").value = ""; $("sfxPrompt").placeholder = "Last: " + v; });
addEventListener("fsl:tab", e => { if (e.detail !== "sounds") stop(); });
renderCats(); renderList(); saveB();
window.FSLSfx = { L, E, render, wav, design, play, stop, get basket() { return basket; } };
})();
