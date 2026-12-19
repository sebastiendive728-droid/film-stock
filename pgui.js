// Film Stock Lab: PowerGrade builder. Turns a look into an editable DaVinci Resolve node tree (.drx) plus the LUT files it
// references, and a baked .cube for apps without node graphs. Live preview on your own video or photo, reference matching.
// Everything runs in the browser; nothing is uploaded. No colour keying anywhere: every operation is global and smooth.
{
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const cl = v => v < 0 ? 0 : v > 1 ? 1 : v;
let DATA = null;
// identical to build_luts.py safe() so paths match the installed LUT folder
const safe = s => s.replace(/\//g, "-").replace(/&/g, "and").replace(/→/g, "to").replace(/–/g, "-").replace(/'/g, "").replace(/[^A-Za-z0-9 ._\-]/g, "").replace(/\s+/g, " ").trim();
const catFolder = cid => { const i = DATA.cats.findIndex(c => c[0] === cid); return `${String(i + 1).padStart(2, "0")} ${safe(DATA.cats[i][1])}`; };
const stockLut = s => `Film Stock Lab/${catFolder(s.cat)}/${safe(s.name)}.cube`;
const inputLut = p => `Film Stock Lab/00 Camera Log to Rec709/${safe(p.label)} to Rec709.cube`;
const PRINTS = ["none", "kodak-2383", "kodak-2393", "fuji-3513", "fuji-3521", "technicolor-enr", "deluxe-cce"];
const FX = id => "com.blackmagicdesign.resolvefx." + id;
const stockBy = id => DATA.stocks.find(s => s.id === id);
const LW = [0.2126, 0.7152, 0.0722];

function sampleLUT(lut, N, c) { // trilinear
  const s = N - 1, f = c.map(v => cl(v) * s), i0 = f.map(v => Math.min(N - 2, v | 0)), d = f.map((v, k) => v - i0[k]), N2 = N * N, o = [0, 0, 0];
  for (let dz = 0; dz < 2; dz++) for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) { const w = (dx ? d[0] : 1 - d[0]) * (dy ? d[1] : 1 - d[1]) * (dz ? d[2] : 1 - d[2]), idx = ((i0[2] + dz) * N2 + (i0[1] + dy) * N + i0[0] + dx) * 3; o[0] += lut[idx] * w; o[1] += lut[idx + 1] * w; o[2] += lut[idx + 2] * w; }
  return o;
}
const mixv = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

// ================================================================ state
let match = null; // { th, name, score }
function cfg() {
  const F = window.FSLStudio, st = F && F.state, fromStudio = $("pgSrcStudio").checked && !!F;
  const stock = fromStudio ? F.stockById(st.stock) : stockBy($("pgStock").value);
  return { F, st, fromStudio, stock, custom: fromStudio && st.useCustom, print: $("pgPrint").value, profile: FSLLog.PROFILES.find(p => p.id === $("pgLog").value),
    warm: +$("pgTemp").value, tint: +$("pgTint").value, exp: +$("pgExp").value, con: +$("pgCon").value, sat: +$("pgSat").value, str: +$("pgStr").value,
    vig: +$("pgVig").value / 100, soft: +$("pgSoft").value / 100, grainAmt: +$("pgGrainAmt").value / 100, tilt: $("pgTilt").checked, glow: $("pgGlow").checked, hal: $("pgHal").checked,
    lens: $("pgLens").checked, fx: $("pgFx").checked, ver: +$("pgVer").value, name: safe($("pgName").value || "My Film Look") || "My Film Look",
    match: match && $("pgMatchOn").checked ? match : null, matchMix: +$("pgMatchMix").value / 100 };
}
// White balance and exposure in stops per channel. Warmth 100 = red +1 stop / blue -1 stop; tint 100 = green -0.8 stop.
// Log footage: they are Offset nodes BEFORE the CST, on the log code values, where an offset is an exact exposure change in the
// camera's own space (that is how a camera white-balances). Rec.709 footage: RGB Gain after the input node.
function stops(c) { const w = c.warm / 100, t = c.tint / 100; return { wb: [w, -0.8 * t, -w], ev: c.exp }; }
function gains(c) { const s = stops(c); return s.wb.map(v => +Math.pow(2, (v + s.ev) / 2.4).toFixed(4)); }
function offsets(c, id) { const s = stops(c), k = FSLLog.stopSlope(id); return { wb: s.wb.map(v => v * k), ev: s.ev * k }; }
const r4 = v => +v.toFixed(4);
function baseOps(v, c, g) {
  let x = [v[0] * g[0], v[1] * g[1], v[2] * g[2]].map(cl);
  if (c.con !== 1) x = x.map(u => cl((u - 0.435) * c.con + 0.435));
  if (c.sat !== 50) { const s = c.sat / 50, y = LW[0] * x[0] + LW[1] * x[1] + LW[2] * x[2]; x = x.map(u => cl(y + (u - y) * s)); }
  return x;
}
// colour pipeline as a LUT: [log -> 709] -> WB/exposure -> contrast -> saturation -> film -> print -> studio look -> reference match
function gradeLUT(c, N, profileId, opts = {}) {
  const F = c.F, isLog = profileId && profileId !== "rec709", g = isLog ? [1, 1, 1] : gains(c), off = isLog ? offsets(c, profileId) : null, filmP = c.custom ? F.customParams(c.st.custom) : c.stock.p, printP = c.print !== "none" ? stockBy(c.print).p : null;
  const LN = 17, look = studioHasLook(c) ? F.lookLUT(c.st, LN, { film: false }) : null, m = opts.noMatch ? null : c.match, out = new Float32Array(N * N * N * 3); let o = 0;
  const mo = [0, 0, 0];
  for (let b = 0; b < N; b++) for (let gg = 0; gg < N; gg++) for (let r = 0; r < N; r++) {
    let v = [r / (N - 1), gg / (N - 1), b / (N - 1)];
    if (isLog) v = FSLLog.toDisplay([v[0] + off.wb[0] + off.ev, v[1] + off.wb[1] + off.ev, v[2] + off.wb[2] + off.ev], profileId);
    v = baseOps(v, c, g); v = mixv(v, FSL.apply(v, filmP), c.str / 100); if (printP) v = FSL.apply(v, printP); if (look) v = sampleLUT(look, LN, v);
    if (m) { FSLMatch.model(v, m.th, mo); v = mixv(v, mo, c.matchMix); }
    out[o++] = v[0]; out[o++] = v[1]; out[o++] = v[2];
  }
  return out;
}
const bakedLUT = (c, N = 33) => gradeLUT(c, N, c.profile.id);
function matchLUT(c, N = 33) { const out = new Float32Array(N * N * N * 3), mo = [0, 0, 0]; let o = 0;
  for (let b = 0; b < N; b++) for (let g = 0; g < N; g++) for (let r = 0; r < N; r++) { const v = [r / (N - 1), g / (N - 1), b / (N - 1)]; FSLMatch.model(v, c.match.th, mo); out[o++] = mo[0]; out[o++] = mo[1]; out[o++] = mo[2]; } return out; }
function studioHasLook(c) { const st = c.st; return c.fromStudio && (st.dev !== "standard" || st.color !== "none" || /gameboy|nes|pico8|c64|cga|vboy|mac|teletext/.test(st.pixel) || (st.scanner && st.scanner !== "none")); }
const studioLens = c => c.fromStudio && c.lens ? c.st.lens : "none";

// ================================================================ node tree
function buildNodes(c) {
  const N = [], add = (label, params, desc, extra = {}) => N.push(Object.assign({ label, params, desc }, extra));
  const st = c.st, cam = c.fromStudio ? c.F.camById(st.cam) : null, L = c.fromStudio ? st.lensAmt / 100 : 0, sl = studioLens(c);
  const wtxt = `warmth ${c.warm > 0 ? "+" : ""}${c.warm}, tint ${c.tint > 0 ? "+" : ""}${c.tint}`;
  if (c.profile.id === "rec709") {
    add("CST · Rec.709 in", {}, "Your footage is already Rec.709, so no conversion is needed. Kept so every PowerGrade has the same structure.");
    const e = r4(Math.pow(2, c.exp / 2.4)), wb = stops(c).wb.map(v => r4(Math.pow(2, v / 2.4)));
    add("WB", { gain: { r: wb[0], g: wb[1], b: wb[2] } }, `White balance as RGB Gain: R ${wb[0]}, G ${wb[1]}, B ${wb[2]} (${wtxt}). Primaries › Gain wheel.`);
    add("EXPOSURE", { gain: { master: e } }, `Exposure ${c.exp > 0 ? "+" : ""}${c.exp} EV as master Gain ${e}.`);
  } else {
    const o = offsets(c, c.profile.id), ui = v => r4(v * 25), k = FSLLog.stopSlope(c.profile.id).toFixed(4);
    add("EXPOSURE", { offset: { r: ui(o.ev), g: ui(o.ev), b: ui(o.ev) } }, `Exposure ${c.exp > 0 ? "+" : ""}${c.exp} EV as Offset on the log signal, before the CST (${k} code values per stop for ${c.profile.label.split(" / ")[0]}), so it acts like opening the iris.`);
    add("WB", { offset: { r: ui(o.wb[0]), g: ui(o.wb[1]), b: ui(o.wb[2]) } }, `White balance as RGB Offset on the log signal, before the CST, in the camera's own colour space (${wtxt}). Primaries › Offset wheel.`);
    add(`CST · ${c.profile.label.split(" / ")[0]} → 709`, { lut: inputLut(c.profile) }, `Converts ${c.profile.label} to Rec.709 Gamma 2.4 using the manufacturer's published log curve and gamut. Swap it for a Resolve CST if you prefer.`, { file: "input" });
  }
  add("CONTRAST", { contrast: c.con, pivot: 0.435 }, `Contrast ${c.con.toFixed(2)} around pivot 0.435.`);
  add("SATURATION", { saturation: c.sat }, `Saturation ${c.sat} (50 = neutral).`);
  if (c.custom) add("FILM · My custom stock", { lut: `Film Stock Lab/My Looks/${c.name} stock.cube`, key: { outputGain: c.str / 100 } }, "Your custom stock from the Studio. Lower Key Output Gain to fade it.", { file: "custom" });
  else add(`${c.stock.cat === "movie" ? "LOOK" : "FILM"} · ${c.stock.name.split(" / ")[0]}`, { lut: stockLut(c.stock), key: { outputGain: c.str / 100 } }, `${c.stock.cat === "movie" ? "Preset grade" : "Film emulation"} LUT at ${c.str}% (Key palette › Key Output Gain).`, { file: "stock" });
  if (c.print !== "none") { const p = stockBy(c.print); add(`PRINT · ${p.name}`, { lut: stockLut(p) }, "Print-film stage on top of the negative.", { file: "print" }); }
  if (studioHasLook(c)) add("LOOK · develop + colour", { lut: `Film Stock Lab/My Looks/${c.name} look.cube` }, "Your Studio darkroom process, colour shift and scanner tone, baked into one LUT.", { file: "look" });
  if (c.match) add("MATCH · reference", { lut: `Film Stock Lab/My Looks/${c.name} match.cube`, key: { outputGain: r4(c.matchMix) } }, `Reference match (global lift/gamma/gain + saturation, no keying), score ${c.match.score.toFixed(1)}. Fade with Key Output Gain.`, { file: "match" });
  const tiltR = +(0.5 + 0.45 * (sl === "tilt" ? L : 0.7)).toFixed(3);
  if (sl === "tilt" || c.tilt) {
    add("TILT-SHIFT · top", { window: { type: "linear", size: 70, aspect: 5, tilt: 84, soft: 28 }, blur: { radius: tiltR } }, "Linear window over the top of the frame + Blur. Drag the window to your horizon.");
    add("TILT-SHIFT · bottom", { window: { type: "linear", size: 70, aspect: 5, tilt: 16, soft: 28 }, blur: { radius: tiltR } }, "Linear window over the bottom + Blur.");
  }
  const soft = Math.max(c.soft, sl === "soft" ? 0.3 + 0.35 * L : 0);
  if (soft > 0) add("SOFT BLOOM", { blur: { radius: +(0.55 + 0.2 * soft).toFixed(3) }, key: { outputGain: +soft.toFixed(3) } }, `Blur mixed back in at ${Math.round(soft * 100)}% with Key Output Gain: a Pro-Mist glow.`);
  if (sl === "freelens") add("FREELENS", { window: { type: "linear", size: 65, aspect: 20, rotate: 30, pan: 30, soft: 35 }, blur: { radius: +(0.5 + 0.4 * L).toFixed(3) } }, "Tilted blur plane. Rotate the window to taste.");
  if (sl === "pinhole") add("PINHOLE SOFTNESS", { blur: { radius: +(0.55 + 0.15 * L).toFixed(3) } }, "Overall softness of a lensless camera.");
  if (cam && c.lens && (sl === "leak" || (cam.o.leak || 0) > 0.2)) add("LIGHT LEAK", { window: { type: "circle", size: 58, pan: 92, tilt: 38, soft: 70 }, gain: { r: 1.35, g: 1.1, b: 0.85 } }, "Soft circle window at the frame edge with warm Gain. Move it around.");
  if (cam && c.lens && (cam.o.flash || 0) > 0.4) { add("FLASH · falloff", { gain: { master: 0.7 } }, "Darkens the frame like on-camera flash falling off…"); add("FLASH · subject", { window: { type: "circle", size: 56, soft: 55 }, gain: { master: 1.42 } }, "…and brings the subject in the centre back up."); }
  const vig = Math.max(c.vig, cam && c.lens ? Math.max(cam.o.vig || 0, sl === "petzval" ? .5 * L : 0, sl === "pinhole" ? .7 * L + .2 : 0) : 0);
  if (vig > 0.05) { const gv = +(1 - 0.4 * vig).toFixed(3); add("VIGNETTE · darken", { gain: { master: gv } }, `Darkens the whole frame (${Math.round(vig * 100)}%)…`); add("VIGNETTE · centre", { window: { type: "circle", size: 60, soft: 45 }, gain: { master: +(1 / gv).toFixed(3) } }, "…and a soft circle window restores the centre. Resize it for a tighter vignette."); }
  if (c.fx) {
    if (c.glow || sl === "anamorphic") add("FX · Glow", { ofx: { pluginId: FX("glow"), params: {} } }, "Highlight glow around practicals and bright sky.", { studio: true });
    if (cam && c.lens) {
      const fx = { swirl: "radialblur", petzval: "radialblur", zoom: "zoomblur", motion: "directionalblur", ca: "chromaticaberration", fisheye: "lensdistortion", prism: "mirror", kaleido: "mirror" }[sl];
      if (fx) add(`FX · ${({ radialblur: "Radial Blur", zoomblur: "Zoom Blur", directionalblur: "Directional Blur", chromaticaberration: "Chromatic Aberration", lensdistortion: "Lens Distortion", mirror: "Mirrors" })[fx]}`, { ofx: { pluginId: FX(fx), params: {} } }, "ResolveFX at default settings: open the Effects panel on this node to tune it.", { studio: true });
      if ((cam.o.ca || 0) > 0.3 && sl !== "ca") add("FX · Chromatic Aberration", { ofx: { pluginId: FX("chromaticaberration"), params: {} } }, "The camera's cheap-lens colour fringing.", { studio: true });
      if ((cam.o.dist || 0) > 0.3 && sl !== "fisheye") add("FX · Lens Distortion", { ofx: { pluginId: FX("lensdistortion"), params: {} } }, "The camera's barrel distortion.", { studio: true });
      if (["pixel", "gameboy", "nes", "pico8", "c64", "cga", "vboy", "mac", "teletext"].includes(st.pixel)) add("FX · Mosaic Blur (pixels)", { ofx: { pluginId: FX("mosaicblur"), params: {} } }, "Big pixels. Set the cell size in the Effects panel.", { studio: true });
      if (st.pixel === "crt") add("FX · Scanlines", { ofx: { pluginId: FX("scanline"), params: {} } }, "CRT scanlines.", { studio: true });
      if (st.pixel === "vhs") add("FX · Analog Damage", { ofx: { pluginId: FX("analogdamage"), params: {} } }, "VHS-style tape damage.", { studio: true });
      if (st.dust > 30 || st.scratches) add("FX · Film Damage", { ofx: { pluginId: FX("filmdamage"), params: {} } }, "Dust, hair and scratches.", { studio: true });
    }
    const halS = c.custom ? 0.1 : c.stock.halation;
    if (c.hal && halS > 0.1) add("FX · Halation", { ofx: { pluginId: FX("halationplugin"), params: {} } }, `Red highlight glow. This look suggests about ${Math.round(halS * 100)}% strength.`, { studio: true });
    if (c.grainAmt > 0) add("FX · Film Grain", { ofx: { pluginId: FX("filmgrain"), params: { GrainStrength: +(0.1 + c.grainAmt * 0.9).toFixed(3) } } }, `Film grain at strength ${(0.1 + c.grainAmt * 0.9).toFixed(2)}. Pick a 16mm or 35mm preset in the panel.`, { studio: true });
  }
  return N;
}
function lutFiles(c, nodes) {
  const files = [], F = c.F, add = (path, title, lut, n) => files.push({ path, data: FSLPowerGrade.cube(title, lut, n) });
  for (const n of nodes) {
    if (n.file === "input") add(n.params.lut, `Film Stock Lab - ${safe(c.profile.label)} to Rec709`, FSLLog.lutFor(c.profile.id, 33), 33);
    if (n.file === "stock") add(n.params.lut, `Film Stock Lab - ${safe(c.stock.name)}`, FSL.buildLUT(c.stock.p, 33), 33);
    if (n.file === "print") { const p = stockBy(c.print); add(n.params.lut, `Film Stock Lab - ${safe(p.name)}`, FSL.buildLUT(p.p, 33), 33); }
    if (n.file === "custom") add(n.params.lut, `${c.name} stock`, FSL.buildLUT(F.customParams(c.st.custom), 33), 33);
    if (n.file === "look") add(n.params.lut, `${c.name} look`, F.lookLUT(c.st, 33, { film: false }), 33);
    if (n.file === "match") add(n.params.lut, `${c.name} match`, matchLUT(c, 33), 33);
  }
  return files;
}
function readme(c, nodes) {
  const studioNodes = nodes.filter(n => n.studio).map(n => n.label);
  return `FILM STOCK LAB · PowerGrade "${c.name}"
Made ${new Date().toLocaleDateString()} for footage shot in: ${c.profile.label}
${c.stock && c.stock.inspired && !c.fromStudio ? `\nLook: ${c.stock.name}, an original approximation inspired by the colour style of ${c.stock.inspired}. Not affiliated with the film.\n` : ""}
WHAT'S INSIDE
  ${c.name}.drx ..................... the PowerGrade (editable node tree for DaVinci Resolve)
  Film Stock Lab/ ................... the LUT files the nodes use
  Other apps/${c.name} - baked.cube .. one LUT with the whole colour grade, for Premiere Pro, Final Cut, CapCut, OBS…

NODE TREE (left to right)
${nodes.map((n, i) => `  ${String(i + 1).padStart(2)}. ${n.label.padEnd(34)} ${n.studio ? "[needs Resolve Studio] " : ""}${n.desc}`).join("\n")}

INSTALL IN DAVINCI RESOLVE
  1. Copy the "Film Stock Lab" folder into Resolve's LUT folder, merging with any that's already there:
       macOS:   /Library/Application Support/Blackmagic Design/DaVinci Resolve/LUT/
       Windows: C:\\ProgramData\\Blackmagic Design\\DaVinci Resolve\\Support\\LUT\\
       Linux:   /opt/resolve/LUT/
     (or Project Settings › Color Management › Lookup Tables › Open LUT Folder), then click "Update Lists".
  2. Color page › Gallery › PowerGrade album › right-click › Import › choose "${c.name}.drx".
  3. Select a clip, right-click the PowerGrade › Apply Grade (or middle-click it).
  Project setting: DaVinci YRGB (not colour managed) with Timeline colour space Rec.709 Gamma 2.4.
  With Resolve Color Management, set the clip's input colour space to "Bypass" or delete node 1.

TWEAKING
  Every node is a normal Resolve node. White balance and exposure are RGB Gain, so you can keep correcting them on the Gain wheel.
  No node uses a qualifier or colour key: every adjustment is global, windows (with soft edges) are only used for lens effects.
  If a node shows a missing LUT, right-click it › LUT › Film Stock Lab and pick the file again.
${studioNodes.length ? `\n  These nodes use ResolveFX that only DaVinci Resolve Studio includes. In the free version, delete or disable them:\n  ${studioNodes.join(", ")}\n` : ""}
OTHER EDITORS (no node graphs, so use the baked LUT)
  Premiere Pro: Lumetri Color › Basic Correction › Input LUT › Browse › "${c.name} - baked.cube"
  Final Cut Pro: Effects › Color › Custom LUT › Choose Custom LUT
  CapCut: Adjust › LUT › Import LUT        After Effects: Effect › Utility › Apply Color LUT
  The baked LUT expects ${c.profile.label} footage straight from the camera.
`;
}
let DL = null; window.claude?.use?.("downloads").then(d => DL = d).catch(() => {});
async function save(name, data) { if (!DL) { msg("Downloading isn't available in this view. Open the page on claude.ai."); return false; } try { await DL.save({ filename: name, data }); msg("Saved " + name); return true; } catch { msg("Download cancelled."); return false; } }
const msg = t => { $("pgMsg").textContent = t; };

// ================================================================ PREVIEW (WebGL2 with 2D fallback)
const cv = $("pgCanvas"), stage = $("pgStage");
let userMedia = false, media = null, isVideo = false, lutData = null, LUTN = 33, fx = { vig: 0, soft: 0, tilt: 0, grain: 0 }, split = 0.5, mode = "graded", flick = 0, flickOn = false;
let gl = null, prog = null, texImg = null, texLut = null, U = {};
try { gl = cv.getContext("webgl2", { preserveDrawingBuffer: true, premultipliedAlpha: false }); } catch {}
if (gl) {
  const vs = `#version 300 es
  in vec2 p; out vec2 uv; void main(){ uv = vec2(p.x*.5+.5, .5-p.y*.5); gl_Position = vec4(p,0,1); }`;
  const fs = `#version 300 es
  precision highp float; precision highp sampler3D;
  in vec2 uv; out vec4 o; uniform sampler2D img; uniform sampler3D lut; uniform float N, vig, soft, tilt, grain, split, t, asp; uniform int mode; uniform vec2 px;
  vec3 blur(vec2 u, float r){ vec3 s = vec3(0);
    for (int i = 0; i < 16; i++){ float a = float(i)*2.39996; float rr = r*sqrt((float(i)+.5)/16.); s += texture(img, u + vec2(cos(a), sin(a))*rr*vec2(1./asp,1.)).rgb; } return s/16.; }
  float h(vec2 q){ q = fract(q*vec2(.1031,.1030)); q += dot(q, q.yx+33.33); return fract((q.x+q.y)*q.x); }
  vec3 grade(vec2 u){
    vec3 c = texture(img, u).rgb;
    if (tilt > 0.) { float m = smoothstep(.12, .42, abs(u.y - .5)); if (m > 0.) c = mix(c, blur(u, .018*tilt*m), m); }
    if (soft > 0.) { vec3 b = blur(u, .012); c = mix(c, max(c, b), soft); }
    c = texture(lut, clamp(c,0.,1.)*((N-1.)/N) + .5/N).rgb;
    if (vig > 0.) { float d = length((u-.5)*vec2(asp,1.))/length(vec2(asp,1.)*.5); c *= mix(1.-.42*vig, 1., 1.-smoothstep(.35, 1., d)); }
    if (grain > 0.) { vec2 q = gl_FragCoord.xy + t*17.; float n = (h(q) + h(q+71.3) - 1.); float y = dot(c, vec3(.2126,.7152,.0722)); c += n*grain*.05*(1.-abs(y-.5)*1.4); }
    return clamp(c,0.,1.);
  }
  void main(){
    vec2 u = uv; float sasp = asp;
    if (mode == 3) { bool left = uv.x < .5; u = vec2(fract(uv.x*2.), uv.y); if (left) { o = vec4(texture(img, u).rgb,1); } else { o = vec4(grade(u),1); } if (abs(uv.x-.5) < px.x*2.) o = vec4(1); return; }
    if (mode == 2) { o = vec4(texture(img, u).rgb,1); return; }
    if (mode == 1 && uv.x < split) { o = vec4(texture(img, u).rgb,1); if (abs(uv.x - split) < px.x*1.5) o = vec4(1); return; }
    o = vec4(grade(u),1);
    if (mode == 1 && abs(uv.x - split) < px.x*1.5) o = vec4(1);
  }`;
  const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
  try {
    prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(prog); gl.useProgram(prog);
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, "p"); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    ["img", "lut", "N", "vig", "soft", "tilt", "grain", "split", "t", "asp", "px", "mode"].forEach(k => U[k] = gl.getUniformLocation(prog, k));
    gl.uniform1i(U.img, 0); gl.uniform1i(U.lut, 1);
    texImg = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, texImg);
    [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER].forEach(p => gl.texParameteri(gl.TEXTURE_2D, p, gl.LINEAR)); [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach(p => gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE));
    texLut = gl.createTexture(); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_3D, texLut);
    [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER].forEach(p => gl.texParameteri(gl.TEXTURE_3D, p, gl.LINEAR)); [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R].forEach(p => gl.texParameteri(gl.TEXTURE_3D, p, gl.CLAMP_TO_EDGE));
  } catch (e) { console.warn("WebGL preview unavailable, using 2D", e); gl = null; }
}
const MODES = { graded: 0, split: 1, original: 2, side: 3, reference: 0 };
let ctx2 = null;
const dims = () => isVideo ? [media.videoWidth, media.videoHeight] : [media.naturalWidth || media.width, media.naturalHeight || media.height];
function fitCanvas(w, h, maxW) { const sbs = mode === "side", s = Math.min(1, maxW / (sbs ? 2 * w : w), maxW / h), W = Math.round((sbs ? 2 * w : w) * s), H = Math.round(h * s); if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; } stage.style.aspectRatio = W + "/" + H; }
function uploadLUT() { if (gl && lutData) { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_3D, texLut); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGB16F, LUTN, LUTN, LUTN, 0, gl.RGB, gl.FLOAT, lutData); } }
let frameT = 0, renderMax = 1600, rendering = false;
function draw() {
  if (!media || !lutData) return;
  const [w, h] = dims(); if (!w || !h) return;
  const m = flickOn ? (flick ? 2 : 0) : MODES[mode];
  $("pgRefView").hidden = mode !== "reference" || !refImg;
  $("pgTagL").hidden = !(mode === "split" || mode === "side"); $("pgTagR").hidden = !(mode === "split" || mode === "side");
  $("pgTagOne").hidden = !(mode === "original" || mode === "graded" || flickOn); $("pgTagOne").textContent = (m === 2 ? "ORIGINAL" : "GRADED");
  if (gl) {
    fitCanvas(w, h, renderMax);
    gl.viewport(0, 0, cv.width, cv.height);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, texImg); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, media);
    gl.uniform1f(U.N, LUTN); gl.uniform1f(U.vig, fx.vig); gl.uniform1f(U.soft, fx.soft); gl.uniform1f(U.tilt, fx.tilt); gl.uniform1f(U.grain, fx.grain);
    gl.uniform1f(U.split, split); gl.uniform1f(U.t, (frameT++ % 97)); gl.uniform1f(U.asp, w / h); gl.uniform2f(U.px, 1 / cv.width, 1 / cv.height); gl.uniform1i(U.mode, m);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  } else {
    if (!ctx2) ctx2 = cv.getContext("2d", { willReadFrequently: true });
    fitCanvas(w, h, 900); const W = mode === "side" ? cv.width / 2 : cv.width;
    ctx2.drawImage(media, 0, 0, W, cv.height); const id = ctx2.getImageData(0, 0, W, cv.height), out = ctx2.createImageData(W, cv.height);
    FSL.applyLUT(id.data, out.data, lutData, LUTN, 1);
    if (m === 1) { const sx = Math.round(split * W); for (let y = 0; y < cv.height; y++) for (let x = 0; x < sx; x++) { const i = (y * W + x) * 4; out.data[i] = id.data[i]; out.data[i + 1] = id.data[i + 1]; out.data[i + 2] = id.data[i + 2]; } }
    if (m === 2) ctx2.putImageData(id, 0, 0); else if (m === 3) { ctx2.putImageData(id, 0, 0); ctx2.putImageData(out, W, 0); } else ctx2.putImageData(out, 0, 0);
  }
}
let raf = 0;
function loop() { cancelAnimationFrame(raf); const tick = () => { if (isVideo && !media.paused) { draw(); syncSeek(); raf = requestAnimationFrame(tick); } }; raf = requestAnimationFrame(tick); }
function syncSeek() { if (isVideo && media.duration) { $("pgSeek").value = Math.round(media.currentTime / media.duration * 1000); $("pgTime").textContent = media.currentTime.toFixed(1) + "s"; } }
const decodeId = () => userMedia ? $("pgLog").value : "rec709";
let lutT = 0;
function refreshPreview(c) {
  clearTimeout(lutT); lutT = setTimeout(() => {
    LUTN = gl ? 33 : 25; lutData = gradeLUT(c, LUTN, decodeId()); uploadLUT();
    const sl = studioLens(c), L = c.fromStudio ? c.st.lensAmt / 100 : 0, nodes = buildNodes(c);
    fx = { vig: nodes.some(n => n.label.startsWith("VIGNETTE")) ? Math.max(c.vig, c.fromStudio && c.lens ? (c.F.camById(c.st.cam).o.vig || 0) : 0, 0.15) : 0,
      soft: Math.max(c.soft, sl === "soft" ? .3 + .35 * L : 0) * (1 + (c.glow && c.fx ? .3 : 0)), tilt: (c.tilt || sl === "tilt") ? 1 : 0, grain: c.fx ? c.grainAmt : 0 };
    draw(); scheduleAnalysis();
  }, 50);
}
function setMode(m) {
  if (m === "flicker") { flickOn = !flickOn; $("pgCmp").querySelector('[data-m="flicker"]').setAttribute("aria-pressed", flickOn); clearInterval(flickT); if (flickOn) flickT = setInterval(() => { flick ^= 1; draw(); }, 650); else { flick = 0; draw(); } return; }
  if (m === "reference" && !refImg) { msg("Load a reference grade first (Match a reference grade, below)."); return; }
  mode = m; document.querySelectorAll("#pgCmp [data-m]").forEach(b => b.dataset.m !== "flicker" && b.setAttribute("aria-pressed", b.dataset.m === mode)); draw();
}
let flickT = 0;

// ---------------------------------------------------------------- media + log detection + auto balance
function frameData(w = 160) { // current source frame, small
  const [W, H] = dims(), h = Math.max(1, Math.round(w * H / W)), c = document.createElement("canvas"); c.width = w; c.height = h; const g = c.getContext("2d", { willReadFrequently: true });
  g.drawImage(media, 0, 0, w, h); let d = g.getImageData(0, 0, w, h);
  let sum = 0; for (let i = 0; i < d.data.length; i += 16) sum += d.data[i] + d.data[i + 1] + d.data[i + 2];
  if (sum / (d.data.length / 16) < 3 && gl) { // some browsers hand back a black frame for video; read it back through WebGL instead
    const pm = mode, pf = flickOn; mode = "original"; flickOn = false; draw(); g.drawImage(cv, 0, 0, w, h); d = g.getImageData(0, 0, w, h); mode = pm; flickOn = pf; draw(); }
  return d;
}
function detectLog() {
  const d = frameData(160).data, L = [], S = [];
  for (let i = 0; i < d.length; i += 4) { const r = d[i] / 255, g = d[i + 1] / 255, b = d[i + 2] / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b); L.push(0.2126 * r + 0.7152 * g + 0.0722 * b); S.push(mx > 0.02 ? (mx - mn) / mx : 0); }
  L.sort((a, b) => a - b); const p1 = L[Math.floor(L.length * 0.01)], p99 = L[Math.floor(L.length * 0.99)], sat = S.reduce((a, b) => a + b, 0) / S.length;
  return { p1, p99, sat, log: p1 > 0.05 && p99 < 0.82 && sat < 0.32 };
}
function decodedPixels(n = 2400) { // the frame after the CST, before any grading (display Rec.709)
  const d = frameData(120).data, id = decodeId(), px = [], step = Math.max(1, Math.floor(d.length / 4 / n));
  for (let i = 0; i < d.length / 4; i += step) { const k = i * 4; let v = [d[k] / 255, d[k + 1] / 255, d[k + 2] / 255]; if (id !== "rec709") v = FSLLog.toDisplay(v, id); px.push(v); }
  return px;
}
function autoBalance(which = "both") {
  if (!media) return;
  // measure in the camera's own linear space (before any gamut conversion), like an in-camera white balance
  const id = decodeId(), d = frameData(120).data, lin = [];
  for (let i = 0; i < d.length; i += 4 * 3) lin.push(FSLLog.decode([d[i] / 255, d[i + 1] / 255, d[i + 2] / 255], id));
  let sr = 0, sg = 0, sb = 0, n = 0; const Ls = [];
  for (const v of lin) { const y = 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; Ls.push(y); if (y > 0.01 && y < 0.8 && Math.min(...v) > 0.0005) { sr += v[0]; sg += v[1]; sb += v[2]; n++; } }
  const out = [];
  if ((which === "both" || which === "wb") && n > 20) {
    // grey-world on mid-tones, 90% strength so blue hour still looks a little like blue hour
    // exposure-normalised shades-of-grey (Minkowski p = 6). Of seven estimators tested on the 22 Kodak suite photos this had the
    // lowest error (mean 0.28 stop, worst 0.67 stop): bright neutral areas count more than big coloured objects.
    const lumMed = (() => { const q = lin.map(v => 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]).filter(y => y > 0).sort((x, y) => x - y); return q[Math.floor(q.length / 2)] || 0.18; })();
    let er = 0, eg = 0, eb = 0, m = 0;
    for (const v of lin) { if (Math.min(...v) <= 0) continue; const k = 4 * lumMed; er += (v[0] / (v[0] + k)) ** 6; eg += (v[1] / (v[1] + k)) ** 6; eb += (v[2] / (v[2] + k)) ** 6; m++; }
    let sR = Math.log2(sg / sr), sB = Math.log2(sg / sb);
    if (m > 20 && er > 0 && eb > 0) { sR = Math.log2(Math.pow(eg / er, 1 / 6)); sB = Math.log2(Math.pow(eg / eb, 1 / 6)); }
    const str = 0.9;
    const w0 = (sR - sB) / 2 * 100 * str, t0 = (sR + sB) / 2 / 0.8 * 100 * str;
    const w = Math.round(Math.max(-200, Math.min(200, w0))), t = Math.round(Math.max(-200, Math.min(200, t0)));
    setVal("pgTemp", w); setVal("pgTint", t); out.push(`warmth ${w > 0 ? "+" : ""}${w}`, `tint ${t > 0 ? "+" : ""}${t}`);
    if (Math.abs(w0) > 160 || Math.abs(t0) > 160) out.push(`that's a very large correction, so check the "Shot in" profile matches your camera`);
  }
  if (which === "both" || which === "exp") {
    Ls.sort((a, b) => a - b); const med = Ls[Math.floor(Ls.length / 2)], ev = Math.max(-3, Math.min(3, Math.round(Math.log2(0.16 / Math.max(0.002, med)) * 10) / 10));
    setVal("pgExp", ev); out.push(`exposure ${ev > 0 ? "+" : ""}${ev} EV`);
  }
  sync(); return out;
}
async function setMedia(el, kind, label) {
  if (isVideo && media && media !== el) { media.pause(); if (media._url) URL.revokeObjectURL(media._url); }
  media = el; isVideo = kind === "video"; document.querySelectorAll("[data-vidbtn]").forEach(b => { b.dataset.vidbtn = isVideo ? "Graded video" : "Graded image"; b.innerHTML = ico(isVideo ? "video" : "image") + " " + b.dataset.vidbtn; }); $("pgPlay").hidden = $("pgSeek").hidden = $("pgTime").hidden = !isVideo;
  stage.classList.remove("empty");
  if (isVideo) { $("pgPlay").innerHTML = ico("pause") + " Pause"; media.play().catch(() => { $("pgPlay").innerHTML = ico("play") + " Play"; }); loop(); }
  if (isVideo) await new Promise(res => { let done = false; const fin = () => { if (!done) { done = true; res(); } };
    if (media.requestVideoFrameCallback) media.requestVideoFrameCallback(() => setTimeout(fin, 30)); setTimeout(fin, 900); });
  if (userMedia) {
    const det = detectLog(), prof = $("pgLog"), was = prof.selectedOptions[0].text;
    let note;
    if (!det.log && prof.value !== "rec709") { prof.value = "rec709"; note = `${label} looks like normal Rec.709 video (deep blacks, normal contrast), so I switched the footage setting from ${was} to Rec.709. If it really is log, pick your camera's profile again.`; }
    else if (det.log && prof.value === "rec709") note = `${label} looks like log footage (lifted blacks, low contrast). Choose your camera's log profile on the left so the CST converts it correctly.`;
    else note = det.log ? `${label} looks like log footage. Converting it as ${prof.selectedOptions[0].text}.` : `${label} looks like normal Rec.709 video.`;
    const ab = autoBalance("both");
    $("pgMediaNote").textContent = note + ` Auto-balanced: ${ab.join(", ")} (adjust the sliders or press Auto again).`;
  } else $("pgMediaNote").textContent = "Sample photos are normal Rec.709 images, so the preview skips the CST node. Load your own clip to see the full chain.";
  refreshPreview(cfg()); thumbsFromMedia();
}
function loadSample(name) { const im = new Image(); im.onload = () => { userMedia = false; setMedia(im, "image", ""); }; im.src = `photo_${name}.jpg`; }
function loadFile(f) {
  if (!f) return;
  const url = URL.createObjectURL(f);
  if (/^video\//.test(f.type) || /\.(mov|mp4|m4v|webm|mkv)$/i.test(f.name)) {
    const v = document.createElement("video"); v._url = url; v.muted = true; v.loop = true; v.playsInline = true; v.src = url;
    v.onloadeddata = () => { userMedia = true; setMedia(v, "video", f.name); $("pgSample").value = ""; };
    v.onerror = () => msg(`Your browser can't play ${f.name}. Export a short H.264 MP4 proxy and try that.`);
  } else {
    const im = new Image(); im.onload = () => { userMedia = true; setMedia(im, "image", f.name); $("pgSample").value = ""; }; im.onerror = () => msg(`${f.name} couldn't be opened.`); im.src = url;
  }
}

// ================================================================ node graph
function drawGraph() {
  if (!DATA || !window.FSLStudio || !window.FSLStudio.camById) return;
  const c = cfg(), nodes = buildNodes(c);
  $("pgNodes").innerHTML = nodes.map((n, i) => `<li class="${n.studio ? "studio" : ""} ${n.params.lut ? "lut" : ""}" style="--i:${i}"><b><span>${String(i + 1).padStart(2, "0")}</span>${esc(n.label)}</b><small>${esc(n.desc)}</small>${n.studio ? '<em>Studio</em>' : ""}</li>`).join("");
  $("pgCount").textContent = `${nodes.length} nodes · ${nodes.filter(n => n.studio).length} need Resolve Studio`;
  document.querySelectorAll("#pgPresets .preset").forEach(b => b.setAttribute("aria-pressed", !c.fromStudio && b.dataset.id === c.stock.id));
  refreshPreview(c);
}

// ================================================================ presets
const FILTERS = [["movie", "Film-inspired"], ["rich", "Rich cinematic"], ["cinema", "Cinema stocks"], ["trend", "Trending"]];
let filt = "movie";
const presetList = () => filt === "trend" ? DATA.stocks.filter(s => s.trending && s.p.mode !== "bw") : DATA.stocks.filter(s => s.cat === filt);
let thumbSrc = null, thumbKey = "sample"; const thumbCache = new Map();
async function renderPresets() {
  $("pgFilt").innerHTML = FILTERS.map(([k, n]) => `<button type="button" class="mini" data-f="${k}" aria-pressed="${k === filt}">${n}</button>`).join("");
  const list = presetList();
  $("pgPresets").innerHTML = list.map((s, i) => `<button type="button" class="preset" data-id="${s.id}" title="${esc(s.desc)}" style="--i:${i}"><canvas width="160" height="100"></canvas><b>${esc(s.name.split(" / ")[0])}</b><small>${esc(s.inspired || s.best || "")}</small></button>`).join("");
  if (!thumbSrc) { const b = await createImageBitmap(await (await fetch("photo_lighthouse.jpg")).blob()), c = document.createElement("canvas"); c.width = 160; c.height = 100; const g = c.getContext("2d"); const s = Math.max(160 / b.width, 100 / b.height); g.drawImage(b, (160 - b.width * s) / 2, (100 - b.height * s) / 2, b.width * s, b.height * s); thumbSrc = g.getImageData(0, 0, 160, 100); }
  let i = 0; const cards = [...$("pgPresets").querySelectorAll(".preset")];
  const step = () => { for (let k = 0; k < 4 && i < cards.length; k++, i++) { const card = cards[i], s = stockBy(card.dataset.id), g = card.querySelector("canvas").getContext("2d");
      const key = s.id + "|" + thumbKey; let lut = thumbCache.get(key); if (!lut) { lut = thumbKey.startsWith("log:") ? FSLLog.lutFor(thumbKey.slice(4), 17, v => FSL.apply(v, s.p)) : FSL.buildLUT(s.p, 17); thumbCache.set(key, lut); }
      const o = g.createImageData(160, 100); FSL.applyLUT(thumbSrc.data, o.data, lut, 17, 1); g.putImageData(o, 0, 0); }
    if (i < cards.length) setTimeout(step, 0); };
  step(); drawGraphSoon();
}
function thumbsFromMedia(tries = 0) {
  if (!userMedia) return;
  setTimeout(() => { try {
    const fd = frameData(240), t = document.createElement("canvas"); t.width = fd.width; t.height = fd.height; t.getContext("2d").putImageData(fd, 0, 0);
    let sum = 0; for (let i = 0; i < fd.data.length; i += 16) sum += fd.data[i] + fd.data[i + 1] + fd.data[i + 2];
    if (sum / (fd.data.length / 16) < 3 && tries < 10) { thumbsFromMedia(tries + 1); return; } // frame not ready yet: try again shortly
    const c = document.createElement("canvas"); c.width = 160; c.height = 100; const g = c.getContext("2d"), s = Math.max(160 / t.width, 100 / t.height);
    g.drawImage(t, (160 - t.width * s) / 2, (100 - t.height * s) / 2, t.width * s, t.height * s); thumbSrc = g.getImageData(0, 0, 160, 100);
    thumbKey = decodeId() === "rec709" ? "user" + Date.now() : "log:" + decodeId() + Date.now(); renderPresets(); } catch (e) { console.warn(e); } }, 250 + tries * 250);
}
function fillStocks() { $("pgStock").innerHTML = DATA.cats.map(([id, n]) => `<optgroup label="${esc(n)}">${DATA.stocks.filter(s => s.cat === id).map(s => `<option value="${s.id}" ${s.id === "batman-rust" ? "selected" : ""}>${esc(s.name)}</option>`).join("")}</optgroup>`).join(""); }
function setVal(id, v) { const el = $(id); if (el.type === "checkbox") el.checked = !!v; else { const mn = +el.min, mx = +el.max; el.value = el.type === "range" ? Math.min(mx, Math.max(mn, v)) : v; } }
function applyPreset(id, keepBase = false) {
  const s = stockBy(id), pg = s.pg || {};
  $("pgSrcStock").checked = true; $("pgStock").value = id; $("pgPrint").value = "none";
  if (!keepBase) { setVal("pgCon", pg.con || 1); setVal("pgSat", pg.sat || 50); setVal("pgStr", pg.str || 100); }
  setVal("pgVig", Math.round((pg.vig || 0) * 100)); setVal("pgSoft", Math.round((pg.soft || 0) * 100)); setVal("pgGrainAmt", Math.round(s.grain * 100)); setVal("pgTilt", !!pg.tilt); setVal("pgGlow", !!pg.glow); setVal("pgHal", s.halation > 0.1);
  $("pgName").value = safe(s.name.split(" / ")[0]).slice(0, 40);
  sync(); msg(s.inspired ? `${s.name}: inspired by ${s.inspired}. ${s.desc.split(" Inspired by")[0]}` : s.desc);
}
$("pgFilt").addEventListener("click", e => { const b = e.target.closest("[data-f]"); if (b) { filt = b.dataset.f; renderPresets(); } });
$("pgPresets").addEventListener("click", e => { const b = e.target.closest(".preset"); if (!b) return;
  if (b.getAttribute("aria-pressed") === "true" && +$("pgStr").value > 0) { setVal("pgStr", 0); sync(); msg("Look switched off (strength 0). Tap it again to bring it back."); b.classList.add("off"); return; }
  if (b.classList.contains("off")) { b.classList.remove("off"); setVal("pgStr", 100); sync(); return; }
  applyPreset(b.dataset.id, true); });

// ================================================================ prompt bar (deterministic keyword rules, no AI)
const LOGS = [[/s-?log ?2/, "slog2"], [/s-?log ?3.*s-?gamut ?3(?![. ]?cine)/, "slog3"], [/s-?log ?3|\bsony\b/, "slog3cine"], [/c-?log ?3/, "clog3"], [/c-?log ?2/, "clog2"], [/c-?log.*709/, "clog709"], [/c-?log|\bcanon\b/, "clog"],
  [/log ?c ?4|alexa 35|arri ?4/, "logc4"], [/log ?c|\barri\b|alexa/, "logc3"], [/v-?log|panasonic|lumix/, "vlog"], [/f-?log ?2/, "flog2"], [/f-?log|fuji(film)? x/, "flog"], [/n-?log|nikon/, "nlog"],
  [/d-?log|\bdji\b|mavic|osmo/, "dlog"], [/apple log|iphone/, "applelog"], [/braw|blackmagic|bmpcc|film gen ?5/, "bmdfilm5"], [/\bred (camera|komodo|raptor|log|footage)|log3g10|r3d|redcode/, "log3g10"], [/\bhlg\b/, "hlg"], [/rec ?\.?709|no log|\bnot log\b|normal video|standard video/, "rec709"]];
const STOP = new Set(["pastel", "desert", "symmetry", "pink", "yellow", "70s", "storybook", "dark", "noir", "amber", "red", "steel blue", "cool", "imax", "muted", "haze", "orange", "sci-fi", "cyan", "neon", "night", "green", "cyberpunk", "gritty", "heat", "whimsical", "romantic", "rich", "teal", "saturated", "war", "bleach bypass", "desaturated", "skin", "magenta", "dreamy", "warm", "soft", "80s", "thriller", "cold", "natural", "winter", "kodak", "bright", "sepia", "vintage", "americana", "silver retention", "grimy", "grunge", "purple", "ektachrome", "crushed", "graphic", "dust", "saffron", "turquoise", "travel", "musical"]);
function findLog(t) { for (const [re, id] of LOGS) if (re.test(t) && FSLLog.PROFILES.some(p => p.id === id)) return id; return null; }
function findLook(t) {
  const words = " " + t.replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ") + " ";
  let best = null, bestScore = 0;
  for (const s of DATA.stocks) {
    if (s.p.mode === "bw" && !/b ?& ?w|black and white|mono/.test(t)) continue;
    const nm = s.name.split(" / ")[0].replace(/\(.*?\)/g, ""), keys = [nm, nm.replace(/^(kodak|fujifilm|fuji|ilford|harman|agfa|lomography|eastman)\s+/i, ""), s.inspired ? s.inspired.replace(/\(\d+\)/, "").replace(/:.*/, "") : "", ...(s.cat === "movie" ? (s.tags || []).filter(x => !STOP.has(x)) : [])];
    for (const k of keys) { const kk = k.toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim().replace(/^the /, ""); if (kk.length > 2 && words.includes(" " + kk + " ")) { const sc = kk.length + (s.cat === "movie" ? 3 : 0); if (sc > bestScore) { best = s; bestScore = sc; } } }
  }
  return best;
}
const WORDNUM = { a: 1, an: 1, one: 1, two: 2, three: 3, half: 0.5, "a half": 0.5 };
function parsePG(text) {
  const raw = " " + text.toLowerCase().replace(/[“”"]/g, " ") + " ", hits = [];
  // split into clauses so "warmer and darker" or "warmer, less saturated" handle each part
  const clauses = raw.split(/,|;|\band then\b|\bthen\b|\bplus\b|\band\b(?= (?:a |more |less |make |add |lower |raise |bit|slightly|warm|cool|bright|dark|punch|flat|mute|vivid|heavy|light|fine|no ))/).map(s => " " + s.trim() + " ").filter(s => s.trim());
  const before = snapshot();
  const lg = findLog(raw); if (lg) { $("pgLog").value = lg; hits.push("Footage: " + FSLLog.PROFILES.find(p => p.id === lg).label); }
  const look = findLook(raw); if (look) { applyPreset(look.id, true); hits.push("Look: " + look.name.split(" / ")[0]); }
  if (/studio look|my look|from the studio/.test(raw)) { $("pgSrcStudio").checked = true; hits.push("Using your Studio look"); }
  if (/\breset\b|start over|from scratch/.test(raw)) { resetPG(true); hits.push("Reset"); }
  for (const t of clauses) {
    const amt = /\b(much|way|very|a lot|lots|heavy|heavily|strong(ly)?|really|super)\b/.test(t) ? 2 : /\b(slightly|a bit|a little|little bit|touch|subtle|bit|tad)\b/.test(t) ? 0.5 : 1;
    const n = (re) => { const m = t.match(re); if (!m) return null; const v = m[1]; return WORDNUM[v] ?? parseFloat(v); };
    let v;
    // auto
    if (/auto ?(white ?balance|wb|balance)|neutrali[sz]e|fix the (colou?r )?cast|remove (the )?(colou?r )?cast|correct (the )?white/.test(t)) { if (media) hits.push("Auto WB: " + autoBalance("wb").join(", ")); else hits.push("Auto WB needs a clip or photo"); continue; }
    if (/auto ?exposure|fix (the )?exposure|correct (the )?exposure/.test(t)) { if (media) hits.push("Auto exposure: " + autoBalance("exp").join(", ")); continue; }
    // white balance
    if ((v = n(/(?:warmth|temp(?:erature)?|wb)\s*(?:to|=|of)?\s*([+-]?\d+)/)) != null) { setVal("pgTemp", v); hits.push(`Warmth ${v}`); }
    else if (/too (blue|cold|cool)|less blue|remove (the )?blue|fix (the )?blue|warm(er| it up|ing)?|more (orange|yellow|amber|golden)|golden hour|\bgolden\b|\bamber\b/.test(t) && !(look && /\b(golden|amber)\b/.test(t) && !/warm/.test(t))) { bump("pgTemp", 20 * amt); hits.push(`Warmer (warmth ${$("pgTemp").value})`); }
    else if (/too (orange|yellow|warm)|less (orange|yellow)|cool(er| it down)?|cold(er)?|more blue|bluer|\bblue\b/.test(t) && !look) { bump("pgTemp", -20 * amt); hits.push(`Cooler (warmth ${$("pgTemp").value})`); }
    if ((v = n(/tint\s*(?:to|=|of)?\s*([+-]?\d+)/)) != null) { setVal("pgTint", v); hits.push(`Tint ${v}`); }
    else if (/too green|less green|more magenta|pinker|magenta tint/.test(t)) { bump("pgTint", 15 * amt); hits.push(`More magenta (tint ${$("pgTint").value})`); }
    else if (/too (pink|magenta|purple)|less (pink|magenta)|more green|greener|green tint/.test(t)) { bump("pgTint", -15 * amt); hits.push(`More green (tint ${$("pgTint").value})`); }
    // exposure
    if ((v = n(/([+-]\d+(?:\.\d+)?)\s*(?:stops?|ev)\b/)) != null) { setVal("pgExp", v); hits.push(`Exposure ${v > 0 ? "+" : ""}${v} EV`); }
    else if ((v = n(/(?:up|over|brighter|raise exposure|exposure up|open up)\s*(?:by\s*)?(\d+(?:\.\d+)?|a half|half|one|two|a)\s*stops?/)) != null) { bump("pgExp", v); hits.push(`Exposure ${$("pgExp").value} EV`); }
    else if ((v = n(/(?:down|under|darker|lower exposure|exposure down|stop down)\s*(?:by\s*)?(\d+(?:\.\d+)?|a half|half|one|two|a)\s*stops?/)) != null) { bump("pgExp", -v); hits.push(`Exposure ${$("pgExp").value} EV`); }
    else if ((v = n(/exposure\s*(?:to|=|of)?\s*([+-]?\d+(?:\.\d+)?)/)) != null) { setVal("pgExp", v); hits.push(`Exposure ${v} EV`); }
    else if (/too bright|overexposed|darker|darken|moodier|lower exposure/.test(t) || (/\bdark\b/.test(t) && !/too dark/.test(t) && !look)) { bump("pgExp", -0.3 * amt); hits.push(`Darker (exposure ${$("pgExp").value} EV)`); }
    else if (/too dark|underexposed|bright(er|en)?|lighter|more light|lift (it|the image)|raise exposure/.test(t)) { bump("pgExp", 0.3 * amt); hits.push(`Brighter (exposure ${$("pgExp").value} EV)`); }
    // contrast
    if ((v = n(/contrast\s*(?:to|=|of)?\s*(\d+(?:\.\d+)?)/)) != null) { setVal("pgCon", v > 3 ? v / 100 : v); hits.push(`Contrast ${$("pgCon").value}`); }
    else if (/(more|high(er)?|punch(y|ier)|hard(er)?|add|increase|boost) contrast|punchy|crunchy|crush (the )?blacks|deeper blacks|too flat/.test(t)) { bump("pgCon", 0.08 * amt); hits.push(`More contrast (${$("pgCon").value})`); }
    else if (/(less|low(er)?|soft(er)?|reduce|decrease) contrast|flat(ter)?|milky|softer|too contrasty|lift(ed)? (the )?blacks|faded/.test(t)) { bump("pgCon", -0.08 * amt); hits.push(`Less contrast (${$("pgCon").value})`); }
    // saturation
    if (/black and white|b ?& ?w|monochrome|greyscale|grayscale/.test(t) && !look) { setVal("pgSat", 0); hits.push("Black & white (saturation 0)"); }
    else if ((v = n(/sat(?:uration)?\s*(?:to|=|of)?\s*(\d+)/)) != null) { setVal("pgSat", v); hits.push(`Saturation ${v}`); }
    else if (/(less|low(er)?|reduce|decrease) (sat|colou?r)|desat|muted|mute it|washed|faded colou?r|too saturated|too colou?rful|subdued/.test(t)) { bump("pgSat", -8 * amt); hits.push(`Less saturation (${$("pgSat").value})`); }
    else if (/(more|high(er)?|boost|increase) (sat|colou?r)|vivid|saturated|colou?rful|\bpop\b|richer colou?rs?|too dull/.test(t)) { bump("pgSat", 8 * amt); hits.push(`More saturation (${$("pgSat").value})`); }
    // strength
    if ((v = n(/(?:strength|intensity|mix|amount|film)\s*(?:to|=|of|at)?\s*(\d+)\s*%?/)) != null || (v = n(/(\d+)\s*%/)) != null) { setVal("pgStr", v); hits.push(`Look strength ${v}%`); }
    else if (/subtle look|lighter look|weaker|less (of the )?(look|film)|tone it down|too strong/.test(t)) { bump("pgStr", -25); hits.push(`Look strength ${$("pgStr").value}%`); }
    else if (/stronger|more (of the )?(look|film)|full strength/.test(t)) { bump("pgStr", 25); hits.push(`Look strength ${$("pgStr").value}%`); }
    // texture & lens
    if (/no vignette|without (a )?vignette|remove (the )?vignette/.test(t)) { setVal("pgVig", 0); hits.push("No vignette"); } else if (/vignette/.test(t)) { setVal("pgVig", Math.max(+$("pgVig").value, Math.round(30 * amt))); hits.push(`Vignette ${$("pgVig").value}`); }
    if (/no tilt|without tilt/.test(t)) { setVal("pgTilt", false); hits.push("No tilt-shift"); } else if (/tilt|miniature/.test(t)) { setVal("pgTilt", true); hits.push("Tilt-shift"); }
    if (/no (bloom|mist|diffusion)/.test(t)) { setVal("pgSoft", 0); hits.push("No bloom"); } else if (/bloom|pro-?mist|\bmist\b|diffusion|dreamy|soft focus|halo/.test(t)) { setVal("pgSoft", Math.max(+$("pgSoft").value, Math.round(30 * amt))); hits.push(`Soft bloom ${$("pgSoft").value}`); }
    if (/no glow/.test(t)) { setVal("pgGlow", false); hits.push("No glow"); } else if (/\bglow/.test(t)) { setVal("pgGlow", true); hits.push("Glow"); }
    if (/no halation/.test(t)) { setVal("pgHal", false); hits.push("No halation"); } else if (/halation/.test(t)) { setVal("pgHal", true); hits.push("Halation"); }
    if (/no grain|without grain|clean|remove (the )?grain/.test(t)) { setVal("pgGrainAmt", 0); hits.push("No grain"); } else if ((v = n(/grain\s*(?:to|=|of|at)?\s*(\d+)/)) != null) { setVal("pgGrainAmt", v); hits.push(`Grain ${v}`); }
    else if (/heavy grain|grainy|gritty|16 ?mm|pushed|more grain/.test(t)) { setVal("pgGrainAmt", 65); hits.push("Heavy grain"); } else if (/fine grain|light grain|less grain|35 ?mm|imax|65 ?mm/.test(t)) { setVal("pgGrainAmt", 18); hits.push("Fine grain"); } else if (/\bgrain\b/.test(t)) { setVal("pgGrainAmt", 40); hits.push("Grain"); }
    // print / resolve version / free
    const pr = [[/2383/, "kodak-2383"], [/2393/, "kodak-2393"], [/3513/, "fuji-3513"], [/3521/, "fuji-3521"], [/\benr\b|technicolor/, "technicolor-enr"], [/\bcce\b|deluxe/, "deluxe-cce"], [/no print/, "none"]].find(([re]) => re.test(t));
    if (pr && [...$("pgPrint").options].some(o => o.value === pr[1])) { $("pgPrint").value = pr[1]; hits.push(pr[1] === "none" ? "No print" : "Print: " + stockBy(pr[1]).name); }
    if (/free (resolve|version)|no fx|without fx|not studio/.test(t)) { setVal("pgFx", false); hits.push("Free Resolve (no ResolveFX)"); } else if (/resolve studio|with fx/.test(t)) { setVal("pgFx", true); hits.push("ResolveFX on"); }
    if ((v = n(/resolve\s*(\d{2})/)) != null) { $("pgVer").value = v >= 21 ? "21" : "19"; hits.push(`Resolve ${v}`); }
  }
  const nm = text.match(/(?:call(?:ed)? it|name(?:d)? it|name:?)\s+["“]?([^"”,]+)["”]?/i); if (nm) { $("pgName").value = safe(nm[1]).slice(0, 40); hits.push(`Name: ${$("pgName").value}`); }
  sync();
  const uniq = [...new Set(hits)];
  $("pgUnderstood").innerHTML = uniq.length ? `<span class="lbl">${ico("check")} Applied</span> ` + uniq.map(h => `<span class="chip">${esc(h)}</span>`).join(" ") + ` <button type="button" class="mini" id="pgUndoPrompt">${ico("undo")} Undo</button>` : `<span class="note">Nothing recognised. Try a camera (S-Log3, C-Log, iPhone), a look (Batman, Wes Anderson, Dune, 2383 print) or a change (too blue, warmer, +1 stop, punchy, muted, vignette, heavy grain, auto white balance).</span>`;
  if (uniq.length) $("pgUndoPrompt").onclick = () => { restore(before); $("pgUnderstood").innerHTML = `<span class="note">Undone.</span>`; };
  return uniq;
}
const CTRL = ["pgLog", "pgStock", "pgPrint", "pgTemp", "pgTint", "pgExp", "pgCon", "pgSat", "pgStr", "pgVig", "pgSoft", "pgGrainAmt", "pgTilt", "pgGlow", "pgHal", "pgLens", "pgFx", "pgVer", "pgName", "pgSrcStudio", "pgSrcStock"];
const snapshot = () => Object.fromEntries(CTRL.map(id => { const e = $(id); return [id, e.type === "checkbox" || e.type === "radio" ? e.checked : e.value]; }));
function restore(s) { for (const [id, v] of Object.entries(s)) { const e = $(id); if (e.type === "checkbox" || e.type === "radio") e.checked = v; else e.value = v; } sync(); }
const bump = (id, d) => setVal(id, Math.round((+$(id).value + d) * 100) / 100);
const PGMENUS = [["Camera", ["Sony S-Log3", "S-Log2", "Canon C-Log", "C-Log3", "ARRI LogC4", "Panasonic V-Log", "Fuji F-Log2", "iPhone Apple Log", "DJI D-Log", "Blackmagic", "Rec.709"]],
  ["Look", ["The Batman", "Wes Anderson Asteroid City", "Grand Budapest", "Dune", "Blade Runner 2049", "Matrix", "Mad Max", "Oppenheimer", "Barbie", "Wong Kar-wai", "Drive", "La La Land", "Joker", "Se7en"]],
  ["Fix", ["auto white balance", "auto exposure", "too blue", "too orange", "too green", "too dark", "too bright", "too flat", "too saturated"]],
  ["Adjust", ["a bit warmer", "cooler", "+1 stop", "-0.5 stop", "punchy contrast", "flatter", "more saturated", "muted", "subtle look"]],
  ["Texture", ["vignette", "heavy vignette", "tilt-shift", "Pro-Mist bloom", "glow", "halation", "heavy grain", "fine grain", "no grain", "2383 print", "3521 print"]],
  ["Resolve", ["free Resolve", "Resolve Studio", "Resolve 19", "Resolve 21"]]];

// ================================================================ reference matching + analysis
let refImg = null, refPx = null, lastRun = null;
function srcPixelsGraded() { // the final design (current grade, without any match) as pixels
  const c = cfg(), lut = gradeLUT(c, 25, decodeId(), { noMatch: true }), d = frameData(120).data, px = [], step = Math.max(1, Math.floor(d.length / 4 / 1600));
  for (let i = 0; i < d.length / 4; i += step) { const k = i * 4; px.push(sampleLUT(lut, 25, [d[k] / 255, d[k + 1] / 255, d[k + 2] / 255])); }
  return px;
}
// a video reference: grab frames at 20/50/80% so the match reads the whole clip, show the middle one
function loadRefVideo(f) {
  const v = document.createElement("video"); v.muted = true; v.playsInline = true; v.preload = "auto"; v.src = URL.createObjectURL(f);
  const seek = t => new Promise(r => { v.addEventListener("seeked", () => setTimeout(r, 30), { once: true }); v.currentTime = t; });
  v.onerror = () => msg(`Your browser can't play ${f.name}. Export a short H.264 MP4 and try that.`);
  v.onloadeddata = async () => {
    const w = v.videoWidth, h = v.videoHeight, s = Math.min(1, 1280 / Math.max(w, h)), W = Math.round(w * s), H = Math.round(h * s);
    const strip = document.createElement("canvas"); strip.width = W * 3; strip.height = H; const sg = strip.getContext("2d");
    const mid = document.createElement("canvas"); mid.width = W; mid.height = H;
    for (const [k, t] of [[0, .2], [1, .5], [2, .8]]) { await seek(Math.max(0, Math.min(v.duration - .05, v.duration * t))); sg.drawImage(v, k * W, 0, W, H); if (k === 1) mid.getContext("2d").drawImage(v, 0, 0, W, H); }
    URL.revokeObjectURL(v.src);
    const im = new Image(); im.onload = () => useRef(im, f.name + " (3 frames)", strip); im.src = mid.toDataURL("image/jpeg", .92);
  };
}
function loadRef(f) {
  if (!f) return;
  if (/^video\//.test(f.type) || /\.(mov|mp4|m4v|webm|mkv)$/i.test(f.name)) { msg(`Reading frames from ${f.name}…`); loadRefVideo(f); return; }
  const im = new Image(); im.onload = () => useRef(im, f.name); im.onerror = () => msg(`${f.name} couldn't be opened as an image.`); im.src = URL.createObjectURL(f);
}
function useRef(im, name, statsSrc) {
  const f = { name };
    refImg = im; $("pgRefView").src = im.src; $("pgRefThumb").src = im.src; $("pgRefBox").classList.add("has");
    const S0 = statsSrc || im, sw = S0.naturalWidth || S0.width, sh = S0.naturalHeight || S0.height, c = document.createElement("canvas"), s = Math.min(1, (statsSrc ? 360 : 200) / Math.max(sw, sh)); c.width = Math.max(1, Math.round(sw * s)); c.height = Math.max(1, Math.round(sh * s));
    const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(S0, 0, 0, c.width, c.height); refPx = FSLMatch.samplePixels(g.getImageData(0, 0, c.width, c.height).data, 1600);
    $("pgRefName").textContent = f.name; $("pgRunMatch").disabled = false; msg(`Reference loaded: ${f.name}. Press "Match it".`); scheduleAnalysis(true);
}
const mopt = () => ({ threshold: +$("pgThr").value, whiteTol: +$("pgWhiteTol").value, shadowTol: +$("pgWhiteTol").value * 2, hueTol: +$("pgHueTol").value, attempts: +$("pgAttempts").value, rounds: 3 });
async function runMatch() {
  if (!refPx) { msg("Load a reference grade image first."); return; }
  if (!media) { msg("Load a clip or pick a sample first."); return; }
  const btn = $("pgRunMatch"); btn.disabled = true; btn.classList.add("busy");
  const src = srcPixelsGraded(), opt = mopt();
  $("pgAttemptsList").innerHTML = ""; $("pgMatchState").textContent = "Matching…";
  const res = await FSLMatch.run(src, refPx, opt, (r, all) => {
    $("pgAttemptsList").insertAdjacentHTML("beforeend", `<li class="${r.g.ok ? "" : "bad"}" style="--i:${all.length}"><b>#${r.n}</b> round ${r.round} · score ${r.m.score.toFixed(2)} ${r.g.ok ? "" : `· blocked: ${r.g.white > opt.whiteTol ? "whites tinted" : r.g.shadow > opt.shadowTol ? "shadows tinted" : r.g.worst + " hue shifted " + r.g.hue.toFixed(0) + "°"}`}</li>`);
    $("pgMatchState").textContent = `Matching… attempt ${all.length}`;
  });
  lastRun = res; const b = res.best;
  match = { th: b.th, score: b.m.score, name: $("pgRefName").textContent };
  $("pgMatchOn").checked = true;
  document.querySelectorAll("#pgAttemptsList li").forEach((li, i) => li.classList.toggle("win", res.all[i] === b));
  const hit = b.m.score <= opt.threshold;
  $("pgMatchState").innerHTML = `${hit ? ico("check") : ico("alert")} Picked attempt #${b.n} of ${res.all.length}: score ${b.m.score.toFixed(2)} (start ${res.base.m.score.toFixed(2)}, target ≤ ${opt.threshold}). ${hit ? "Within your threshold." : "Closest it can get without breaking the guardrails. Loosen them or raise the threshold to go further."}`;
  btn.disabled = false; btn.classList.remove("busy");
  sync(); setTimeout(() => { analyse(); }, 120);
}
function lineChart(cvs, series) {
  const g = cvs.getContext("2d"), W = cvs.width, H = cvs.height; g.clearRect(0, 0, W, H);
  g.strokeStyle = "rgba(0,0,0,.12)"; for (let i = 1; i < 4; i++) { g.beginPath(); g.moveTo(i * W / 4, 0); g.lineTo(i * W / 4, H); g.stroke(); }
  for (const [data, col, fill] of series) { const mx = Math.max(...data, 1e-6); g.beginPath(); data.forEach((v, i) => { const x = i / (data.length - 1) * W, y = H - v / mx * (H - 4); i ? g.lineTo(x, y) : g.moveTo(x, y); }); if (fill) { g.lineTo(W, H); g.lineTo(0, H); g.fillStyle = fill; g.fill(); } g.strokeStyle = col; g.lineWidth = 2; g.stroke(); }
}
function scope(cvs, sets) {
  const g = cvs.getContext("2d"), W = cvs.width, H = cvs.height, cx = W / 2, cy = H / 2, R = W / 2 - 4; g.clearRect(0, 0, W, H);
  g.strokeStyle = "rgba(0,0,0,.15)"; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.moveTo(cx - R, cy); g.lineTo(cx + R, cy); g.moveTo(cx, cy - R); g.lineTo(cx, cy + R); g.stroke();
  for (const [labs, col] of sets) { g.fillStyle = col; for (let i = 0; i < labs.length; i += 2) { const [, a, b] = labs[i]; g.fillRect(cx + a / 80 * R, cy - b / 80 * R, 2, 2); } }
}
let anT = 0; function scheduleAnalysis(now) { if (!refPx || !media) return; clearTimeout(anT); anT = setTimeout(analyse, now ? 10 : 400); }
function analyse() {
  if (!refPx || !media) return;
  const c = cfg(), lut = gradeLUT(c, 25, decodeId()), d = frameData(120).data, px = [], step = Math.max(1, Math.floor(d.length / 4 / 1600));
  for (let i = 0; i < d.length / 4; i += step) { const k = i * 4; px.push(sampleLUT(lut, 25, [d[k] / 255, d[k + 1] / 255, d[k + 2] / 255])); }
  const gl = px.map(p => FSLMatch.lab(...p)), rl = refPx.map(p => FSLMatch.lab(...p)), sg = FSLMatch.stats(gl), sr = FSLMatch.stats(rl), m = FSLMatch.compare(sg, sr);
  const g = c.match ? FSLMatch.guards(c.match.th, mopt()) : null, thr = +$("pgThr").value;
  const row = (name, v, unit, good) => `<tr><th>${name}</th><td><span class="bar"><i style="width:${Math.min(100, v / (good * 3) * 100)}%;background:${v <= good ? "var(--blue)" : v <= good * 2 ? "var(--yellow)" : "var(--red)"}"></i></span></td><td>${v.toFixed(1)} ${unit}</td></tr>`;
  $("pgReport").innerHTML = `<table>${row("Tone (brightness curve)", m.tone, "L*", 3)}${row("Shadows colour", m.bands[0], "ΔE", 3)}${row("Mid-tones colour", m.bands[1], "ΔE", 3)}${row("Highlights colour", m.bands[2], "ΔE", 3)}${row("Saturation", m.sat, "C*", 3)}</table>
    <p class="score ${m.score <= thr ? "ok" : "off"}">${m.score <= thr ? ico("check") : ico("alert")} Overall difference ${m.score.toFixed(2)} · your threshold ${thr}</p>
    ${g ? `<p class="note">Guardrails on the match: whites ${g.white.toFixed(1)} ΔE ${g.white <= +$("pgWhiteTol").value + .05 ? "✓" : "✗"} · biggest hue shift ${g.hue.toFixed(1)}° (${g.worst}) ${g.hue <= +$("pgHueTol").value + .05 ? "✓" : "✗"}</p>` : `<p class="note">No match applied yet. These numbers compare your current grade with the reference.</p>`}`;
  const hist = labs => { const h = new Array(40).fill(0); for (const [L] of labs) h[Math.min(39, Math.max(0, Math.floor(L / 2.5)))]++; return h; };
  lineChart($("pgHist"), [[hist(rl), "#e3262b", "rgba(227,38,43,.12)"], [hist(gl), "#1f5fd6", null]]);
  scope($("pgScope"), [[rl, "rgba(227,38,43,.55)"], [gl, "rgba(31,95,214,.55)"]]);
}

// ================================================================ downloads
async function downloadPG() {
  const c = cfg(), nodes = buildNodes(c); msg("Building…");
  await new Promise(r => setTimeout(r, 20));
  const drx = FSLPowerGrade.makeDRX(nodes.map(n => ({ label: n.label, params: n.params })), { label: c.name, resolveVersion: c.ver });
  const files = [{ name: `${c.name}/${c.name}.drx`, data: drx }, ...lutFiles(c, nodes).map(f => ({ name: `${c.name}/${f.path}`, data: f.data })),
    { name: `${c.name}/Other apps/${c.name} - baked.cube`, data: FSLPowerGrade.cube(`${c.name} - ${c.profile.label} baked`, bakedLUT(c), 33) }, { name: `${c.name}/READ ME.txt`, data: readme(c, nodes) }];
  await save(`${c.name} PowerGrade.zip`, new Blob([FSLPowerGrade.zip(files)], { type: "application/zip" }));
}
// just the PowerGrade file, no zip
async function downloadDRX() {
  const c = cfg(), nodes = buildNodes(c);
  const drx = FSLPowerGrade.makeDRX(nodes.map(n => ({ label: n.label, params: n.params })), { label: c.name, resolveVersion: c.ver });
  const extra = lutFiles(c, nodes).filter(f => /match|custom|studio|my /i.test(f.path));
  if (await save(`${c.name}.drx`, drx) !== false) msg(`Saved ${c.name}.drx. In Resolve: Color page > Gallery > PowerGrade album > right-click > Import. Its LUT nodes use the Film Stock Lab LUTs from the plugin installer${extra.length ? ". This grade also uses a LUT made just for it (" + extra.map(f => f.path.split("/").pop()).join(", ") + "), so download the zip version if you haven't got it" : ""}.`);
}
// the clip itself, graded, with its sound when the browser allows it
async function downloadMedia() {
  if (!media) return;
  const c = cfg();
  if (!isVideo) { const pm = mode, pf = flickOn; mode = "graded"; flickOn = false; renderMax = 4096; draw(); const blob = await new Promise(r => cv.toBlob(r, "image/png")); renderMax = 1600; mode = pm; flickOn = pf; draw();
    await save(`${c.name} graded.png`, blob); return; }
  if (rendering) { rendering = false; return; }
  if (!window.MediaRecorder || !cv.captureStream) { msg("This browser can't record video. Try Chrome, Edge or Safari."); return; }
  const VF = window.FSLVidFmt ? window.FSLVidFmt() : { mime: "video/webm", type: "video/webm", ext: "webm" }, btns = document.querySelectorAll("[data-vidbtn]"), prog = $("pgVidProg");
  const pm = mode, pf = flickOn; mode = "graded"; flickOn = false; renderMax = 1920; rendering = true;
  btns.forEach(b => b.innerHTML = ico("stop") + " Stop and save"); prog.hidden = false; prog.value = 0;
  media.pause(); media.loop = false;
  await new Promise(r => { media.addEventListener("seeked", r, { once: true }); media.currentTime = 0; });
  draw();
  const stream = cv.captureStream(30);
  try { if (!media._dest) { const ac = new AudioContext(); media._ac = ac; media._src = ac.createMediaElementSource(media); media._dest = ac.createMediaStreamDestination(); media._src.connect(media._dest); }
    await media._ac.resume(); media._dest.stream.getAudioTracks().forEach(t => stream.addTrack(t)); media.muted = false; } catch (e) { console.warn("no audio", e); }
  const rec = new MediaRecorder(stream, { mimeType: VF.mime, videoBitsPerSecond: 14e6 }), chunks = [];
  rec.ondataavailable = e => e.data.size && chunks.push(e.data); const stopped = new Promise(r => rec.onstop = r);
  rec.start(250);
  await media.play().catch(() => {});
  await new Promise(res => {
    let done = false; const tick = () => { if (done) return; if (!rendering || media.ended) { done = true; res(); return; } draw(); syncSeek(); prog.value = media.duration ? media.currentTime / media.duration : 0; msg(`Recording the graded clip… ${media.currentTime.toFixed(1)} / ${media.duration.toFixed(1)} s (plays in real time)`);
      media.requestVideoFrameCallback ? media.requestVideoFrameCallback(tick) : requestAnimationFrame(tick); };
    tick(); media.addEventListener("ended", () => { rendering = false; done = true; res(); }, { once: true });
  });
  media.pause(); rec.stop(); await stopped;
  media.muted = true; media.loop = true; rendering = false; renderMax = 1600; mode = pm; flickOn = pf; prog.hidden = true;
  btns.forEach(b => b.innerHTML = ico("video") + " " + b.dataset.vidbtn);
  await save(`${c.name} graded.${VF.ext}`, new Blob(chunks, { type: VF.type }));
  if (VF.ext === "webm") msg(`Saved as WebM: this browser can't record MP4. Resolve may not open WebM, so convert it (e.g. HandBrake) or record in Safari or a recent Chrome.`);
  media.play().catch(() => {}); $("pgPlay").innerHTML = ico("pause") + " Pause"; loop();
}
async function downloadBaked() { const c = cfg(); msg("Baking…"); await new Promise(r => setTimeout(r, 20)); await save(`${c.name} - ${safe(c.profile.label.split(" / ")[0])} baked.cube`, FSLPowerGrade.cube(`${c.name} baked`, bakedLUT(c), 33)); }
async function downloadFilm() { const c = cfg(); const lut = c.custom ? FSL.buildLUT(c.F.customParams(c.st.custom), 33) : FSL.buildLUT(c.stock.p, 33); await save(`${c.custom ? c.name + " stock" : safe(c.stock.name)}.cube`, FSLPowerGrade.cube(c.custom ? c.name : c.stock.name, lut, 33)); }
async function downloadLibrary() {
  const cat = $("pgLib").value; msg("Generating LUTs…"); await new Promise(r => setTimeout(r, 20));
  const files = [];
  if (cat === "inputs") FSLLog.PROFILES.filter(p => p.curve).forEach(p => files.push({ name: inputLut(p), data: FSLPowerGrade.cube(`Film Stock Lab - ${safe(p.label)} to Rec709`, FSLLog.lutFor(p.id, 33), 33) }));
  else DATA.stocks.filter(s => s.cat === cat).forEach(s => files.push({ name: stockLut(s), data: FSLPowerGrade.cube(`Film Stock Lab - ${safe(s.name)}`, FSL.buildLUT(s.p, 33), 33) }));
  const label = cat === "inputs" ? "Camera log to Rec709" : DATA.cats.find(x => x[0] === cat)[1];
  await save(`Film Stock Lab - ${safe(label)} LUTs.zip`, new Blob([FSLPowerGrade.zip(files)], { type: "application/zip" }));
}

// ================================================================ wiring
const ico = n => `<svg class="i" aria-hidden="true"><use href="#i-${n}"></use></svg>`;
const outs = () => document.querySelectorAll("#powergrade .sl").forEach(l => { const i = l.querySelector("input"), o = l.querySelector("output"); if (i && o) o.textContent = i.value; });
let gT = 0; const drawGraphSoon = () => { clearTimeout(gT); gT = setTimeout(drawGraph, 40); };
function sync() { outs(); $("pgStockRow").hidden = $("pgSrcStudio").checked; drawGraphSoon(); }
function resetPG(silent) { setVal("pgTemp", 0); setVal("pgTint", 0); setVal("pgExp", 0); setVal("pgVig", 0); setVal("pgSoft", 0); setVal("pgCon", 1); setVal("pgSat", 50); setVal("pgStr", 100); setVal("pgGrainAmt", 30); setVal("pgTilt", false); setVal("pgGlow", false); setVal("pgHal", true); $("pgPrint").value = "none"; if (!silent) { $("pgPrompt").value = ""; $("pgUnderstood").textContent = ""; } sync(); }
(async () => {
  DATA = await FSLData.load();
  addEventListener("fsl:mystocks", () => { const v = $("pgStock").value; fillStocks(); $("pgStock").value = stockBy(v) ? v : "batman-rust"; renderPresets(); });
  const makers = [...new Set(FSLLog.PROFILES.map(p => p.maker))];
  $("pgLog").innerHTML = makers.map(m => `<optgroup label="${esc(m)}">${FSLLog.PROFILES.filter(p => p.maker === m).map(p => `<option value="${p.id}" ${p.id === "slog3cine" ? "selected" : ""}>${esc(p.label)}</option>`).join("")}</optgroup>`).join("");
  fillStocks();
  $("pgPrint").innerHTML = PRINTS.filter(id => id === "none" || stockBy(id)).map(id => `<option value="${id}">${id === "none" ? "No print stage" : esc(stockBy(id).name)}</option>`).join("");
  $("pgLib").innerHTML = `<option value="inputs">Camera log → Rec.709 (${FSLLog.PROFILES.filter(p => p.curve).length})</option>` + DATA.cats.map(([id, n]) => `<option value="${id}">${esc(n)} (${DATA.stocks.filter(s => s.cat === id).length})</option>`).join("");
  $("pgSample").innerHTML = `<option value="" disabled>Sample photo…</option>` + window.FSL_PHOTOS.filter(p => p[0] !== "chart").map(([v, n]) => `<option value="${v}">${n}</option>`).join("");
  $("pgSample").value = "portrait";
  $("pgPmenus").innerHTML = PGMENUS.map(([n, items]) => `<details class="pm"><summary>${n}</summary><div>${items.map(i => `<button type="button" class="mini" data-pg="${esc(i)}" aria-pressed="false">${esc(i)}</button>`).join("")}</div></details>`).join("");
  const chipUndo = new Map(); // chip label -> controls before it was applied, so a second tap removes it
  $("pgPmenus").addEventListener("click", e => { const b = e.target.closest("[data-pg]"); if (!b) return; const key = b.dataset.pg;
    if (chipUndo.has(key)) { const before = chipUndo.get(key), now = snapshot(); const back = {}; for (const k of Object.keys(before)) if (before[k] !== now[k]) back[k] = before[k]; restore(Object.assign(now, back)); chipUndo.delete(key); b.setAttribute("aria-pressed", "false"); $("pgUnderstood").innerHTML = `<span class="note">Removed "${esc(key)}".</span>`; }
    else { const before = snapshot(); parsePG(key); const after = snapshot(); const changedKeys = Object.keys(after).filter(k => after[k] !== before[k]); if (changedKeys.length) { chipUndo.set(key, Object.fromEntries(changedKeys.map(k => [k, before[k]]))); b.setAttribute("aria-pressed", "true"); } }
    b.closest("details").open = false; });
  $("pgPromptForm").addEventListener("submit", e => { e.preventDefault(); const v = $("pgPrompt").value.trim(); if (!v) return; parsePG(v); $("pgPrompt").value = ""; $("pgPrompt").placeholder = `Last: "${v.slice(0, 60)}" · type another change`; });
  $("pgPromptReset").onclick = () => resetPG();
  $("pgForm").addEventListener("input", e => {
    const id = e.target.id;
    if (id === "pgStock") { const s = stockBy(e.target.value); setVal("pgGrainAmt", Math.round(s.grain * 100)); setVal("pgHal", s.halation > 0.1); }
    if (id === "pgLog" && userMedia) { thumbsFromMedia(); }
    if (/^pg(Thr|WhiteTol|HueTol|Attempts)$/.test(id)) { outs(); scheduleAnalysis(); return; }
    sync();
  });
  $("pgForm").addEventListener("submit", e => e.preventDefault());
  $("pgDl").onclick = downloadPG; $("pgDrx").onclick = downloadDRX; document.querySelectorAll("[data-vidbtn]").forEach(b => b.onclick = downloadMedia); $("pgBaked").onclick = downloadBaked; $("pgFilm").onclick = downloadFilm; $("pgLibBtn").onclick = downloadLibrary;
  $("pgSync").onclick = () => { $("pgSrcStudio").checked = true; const st = window.FSLStudio.state; setVal("pgGrainAmt", st.grain); sync(); msg("Using your current Studio look."); };
  $("pgAutoWB").onclick = () => { if (!media) return; const r = autoBalance("wb"); msg("Auto white balance: " + r.join(", ")); };
  $("pgAutoExp").onclick = () => { if (!media) return; const r = autoBalance("exp"); msg("Auto exposure: " + r.join(", ")); };
  $("pgMedia").onchange = e => { loadFile(e.target.files[0]); e.target.value = ""; };
  $("pgRefFile").onchange = e => { loadRef(e.target.files[0]); e.target.value = ""; };
  $("pgRunMatch").onclick = runMatch;
  $("pgMatchOn").onchange = () => sync(); $("pgMatchMix").oninput = () => { outs(); sync(); };
  $("pgClearMatch").onclick = () => { match = null; $("pgMatchOn").checked = false; $("pgAttemptsList").innerHTML = ""; $("pgMatchState").textContent = "Match removed."; sync(); };
  $("pgSample").onchange = e => loadSample(e.target.value);
  $("pgPlay").onclick = () => { if (!isVideo) return; if (media.paused) { media.play(); $("pgPlay").innerHTML = ico("pause") + " Pause"; loop(); } else { media.pause(); $("pgPlay").innerHTML = ico("play") + " Play"; } };
  $("pgSeek").oninput = e => { if (isVideo && media.duration) { media.currentTime = e.target.value / 1000 * media.duration; media.addEventListener("seeked", () => { draw(); syncSeek(); scheduleAnalysis(); }, { once: true }); } };
  $("pgCmp").addEventListener("click", e => { const b = e.target.closest("[data-m]"); if (b) setMode(b.dataset.m); });
  const hold = $("pgHold"); let prevMode = null;
  const holdOn = () => { if (prevMode === null) { prevMode = mode; mode = "original"; draw(); } }, holdOff = () => { if (prevMode !== null) { mode = prevMode; prevMode = null; draw(); } };
  hold.addEventListener("pointerdown", holdOn); ["pointerup", "pointerleave", "pointercancel"].forEach(ev => hold.addEventListener(ev, holdOff));
  let dragging = false;
  const setSplit = e => { const r = cv.getBoundingClientRect(); split = cl((e.clientX - r.left) / r.width); if (mode !== "split") setMode("split"); else draw(); };
  stage.addEventListener("pointerdown", e => { if (!media || e.target.closest("button,label")) return; dragging = true; stage.setPointerCapture(e.pointerId); setSplit(e); });
  stage.addEventListener("pointermove", e => { if (dragging) setSplit(e); });
  stage.addEventListener("pointerup", () => dragging = false);
  for (const [el, fn] of [[stage, f => loadFile(f)], [$("pgRefBox"), f => loadRef(f)]]) {
    el.addEventListener("dragover", e => { e.preventDefault(); el.classList.add("drop"); });
    el.addEventListener("dragleave", () => el.classList.remove("drop"));
    el.addEventListener("drop", e => { e.preventDefault(); el.classList.remove("drop"); fn(e.dataTransfer.files[0]); });
  }
  renderPresets(); applyPreset("batman-rust"); loadSample("portrait");
  const wait = () => window.FSLStudio && window.FSLStudio.camById && !window.FSLStudio.busy ? drawGraph() : setTimeout(wait, 200); wait();
  let last = ""; setInterval(() => { if (!$("pgSrcStudio").checked || !window.FSLStudio) return; const s = JSON.stringify(window.FSLStudio.state); if (s !== last) { last = s; drawGraph(); } }, 1500);
})();
window.FSLPG = { buildNodes: () => buildNodes(cfg()), cfg, gains, bakedLUT: () => bakedLUT(cfg()), downloadPG, parsePG, applyPreset, loadFile, loadRef, runMatch, autoBalance, setMode, analyse, get webgl() { return !!gl; }, get match() { return match; }, get lastRun() { return lastRun; } };
}
