// Film Stock Lab: make your own film stock.
//  1. From a reference: a photo shot on the film you want + one of your photos -> the matcher fits a smooth, keyless grade.
//  2. From a name: "make me one for Kodak Gold 400" -> built from the closest real stock in the lab, adjusted for the words you typed.
// Saved to "My Stocks" in this browser, so it shows up in the Studio, the PowerGrade creator and the stock room.
{
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const I = n => `<svg class="i"><use href="#i-${n}"/></svg>`;
const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
let DATA = null, DL = null; window.claude?.use?.("downloads").then(d => DL = d).catch(() => {});
async function save(name, data, el) { if (!DL) { el.textContent = "Downloading isn't available in this view. Open the page on claude.ai."; return; } try { await DL.save({ filename: name, data }); el.textContent = "Saved " + name; } catch { el.textContent = "Download cancelled."; } }

const root = $("maker");
root.innerHTML = `<details class="makerbox" open><summary>${I("flask")} <b>Make your own film stock</b> <span class="note">from a reference photo, or just by naming it</span></summary>
<div class="mk">
  <div class="mkcard"><h3>${I("target")} From a reference</h3><p class="note">1. A photo shot on the film you want to copy. 2. One of your photos. The lab fits a smooth global grade (no colour keys) and keeps the best of several attempts.</p>
    <div class="mkpair"><label class="refbox" for="mkRef"><img id="mkRefImg" alt=""><span>${I("upload")}<b>Film example</b><small>shot on the film</small></span></label><input type="file" id="mkRef" accept="image/*,video/*" hidden>
      <label class="refbox blue" for="mkTgt"><img id="mkTgtImg" alt=""><span>${I("upload")}<b>Your photo</b><small>to put it on</small></span></label><input type="file" id="mkTgt" accept="image/*,video/*" hidden></div>
    <div class="row"><input id="mkRefName" class="txt" maxlength="40" placeholder="Name it, e.g. Grandpa's slides" style="flex:1"><button class="btn blue" id="mkRun" type="button" disabled>${I("wand")} Create</button></div>
    <div id="mkRefView"></div><p class="note" id="mkRefMsg"></p>
    <div class="row" id="mkRefAct" hidden><button class="btn" id="mkRefSave" type="button">${I("plus")} Save to My Stocks</button><button class="btn ghost" id="mkRefCube" type="button">${I("download")} .cube</button></div></div>
  <div class="mkcard"><h3>${I("sparkle")} From a name</h3><p class="note">Type any film. If it's already in the lab you'll be taken to it. Otherwise the lab builds one from the closest real stock and the words you use: ISO, expired, pushed, slide, tungsten, B&amp;W, cross-processed…</p>
    <form class="row" id="mkNameForm"><input id="mkName" class="txt" placeholder="make me one for Kodak Gold 400" style="flex:1" aria-label="Film name"><button class="btn" type="submit">${I("wand")} Generate</button></form>
    <div class="chips" id="mkIdeas"></div>
    <div id="mkNameOut"></div></div>
  <div class="mkcard mine"><h3>${I("film")} My stocks</h3><div id="mkMine"></div></div>
</div></details>`;
$("mkIdeas").innerHTML = ["Kodak Gold 400", "expired Fuji Superia 800", "Ilford Delta 400 pushed", "Agfa CT Precisa 200 cross-processed", "Kodak Vision3 50D", "Lomography Redscale 100", "Fuji Velvia 100 expired"].map(t => `<button type="button" class="mini" data-idea="${esc(t)}">${esc(t)}</button>`).join("");

// ---------------------------------------------------------------- helpers
async function imgPixels(file, max = 220) { const b = await createImageBitmap(file), s = Math.min(1, max / Math.max(b.width, b.height)), c = document.createElement("canvas"); c.width = Math.round(b.width * s); c.height = Math.round(b.height * s); const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(b, 0, 0, c.width, c.height); return { data: g.getImageData(0, 0, c.width, c.height), bmp: b }; }
function previewPair(cv, srcBmp, p) { const s = Math.min(1, 560 / Math.max(srcBmp.width, srcBmp.height)), w = Math.round(srcBmp.width * s), h = Math.round(srcBmp.height * s); cv.width = w * 2 + 6; cv.height = h; const g = cv.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, cv.width, h); g.drawImage(srcBmp, 0, 0, w, h); const src = g.getImageData(0, 0, w, h), o = new ImageData(w, h); FSL.applyLUT(src.data, o.data, FSL.buildLUT(p, 25), 25, 1); g.putImageData(o, w + 6, 0); g.fillStyle = "#000a"; g.font = "700 12px sans-serif"; g.fillText("BEFORE", 8, 18); g.fillText("AFTER", w + 14, 18); cv.hidden = false; }
// ---- before / after with a draggable split
function splitView(holder, bmp, getP) {
  const s = Math.min(1, 720 / Math.max(bmp.width, bmp.height)), w = Math.round(bmp.width * s), h = Math.round(bmp.height * s);
  holder.innerHTML = `<div class="ba"><canvas width="${w}" height="${h}" aria-label="Before and after"></canvas><span class="pvtag l">BEFORE</span><span class="pvtag r">AFTER</span></div><input type="range" class="basl" min="0" max="100" value="50" aria-label="Before and after split">`;
  const cv = holder.querySelector("canvas"), g = cv.getContext("2d", { willReadFrequently: true }), sl = holder.querySelector(".basl");
  g.drawImage(bmp, 0, 0, w, h); const base = g.getImageData(0, 0, w, h); let graded = null;
  const draw = () => { if (!graded) return; const sx = Math.round(w * sl.value / 100); g.putImageData(graded, 0, 0); g.putImageData(base, 0, 0, 0, 0, sx, h); g.fillStyle = "#fff"; g.fillRect(sx - 1, 0, 3, h); g.beginPath(); g.arc(sx, h / 2, 12, 0, 7); g.fill(); g.fillStyle = "#111"; g.font = "bold 13px system-ui"; g.textAlign = "center"; g.fillText("⇆", sx, h / 2 + 5); };
  const update = () => { graded = new ImageData(w, h); FSL.applyLUT(base.data, graded.data, FSL.buildLUT(getP(), 33), 33, 1); draw(); };
  sl.oninput = draw; let drag = false; const mv = e => { const r = cv.getBoundingClientRect(); sl.value = Math.round(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * 100); draw(); };
  cv.addEventListener("pointerdown", e => { drag = true; cv.setPointerCapture(e.pointerId); mv(e); }); cv.addEventListener("pointermove", e => drag && mv(e)); cv.addEventListener("pointerup", () => drag = false);
  update(); return { update };
}
// ---- "it got it wrong" prompts: plain words nudge the finished look (all global, no keys)
const FIX0 = () => ({ exp: 0, sat: 1, con: 1, temp: 0, tint: 0, lift: 0, str: 1 });
const FIXES = [
  [/\b(more|too little|not enough) (saturat\w*|colou?r\w*|vibran\w*)|\b(too )?(dull|washed out|grey|gray)\b|\bboost colou?r|\bpunchier colou?r|\bmore vivid/, f => f.sat *= 1.15, "more saturated"],
  [/\b(less|too much|over) ?(saturat\w*|colou?r\w*)|\btoo (saturated|colou?rful|vivid|garish)|\bdesaturat\w*|\bmore muted|\bmute(d)?\b/, f => f.sat /= 1.15, "less saturated"],
  [/\btoo (exposed|bright|light|blown)|\bover ?exposed|\bdarker\b|\bless exposure|\bexpose down|\bbring (it )?down/, f => f.exp -= 0.3, "darker"],
  [/\btoo dark|\bunder ?exposed|\bbrighter\b|\blighter\b|\bmore exposure|\bexpose up|\blift (it|the image) up/, f => f.exp += 0.3, "brighter"],
  [/\btoo (warm|orange|yellow|red)|\bcooler\b|\bcolder\b|\bmore blue\b/, f => f.temp -= 0.25, "cooler"],
  [/\btoo (cool|cold|blue|cyan)|\bwarmer\b|\bmore (orange|warm\w*|golden)/, f => f.temp += 0.25, "warmer"],
  [/\btoo green|\bmore magenta|\bless green/, f => f.tint += 0.3, "less green"],
  [/\btoo (magenta|pink|purple)|\bmore green|\bless (magenta|pink)/, f => f.tint -= 0.3, "less magenta"],
  [/\bmore contrast|\btoo flat|\bpunchier|\bpunch( it)? up|\bharder\b|\bcrisper/, f => f.con *= 1.12, "more contrast"],
  [/\bless contrast|\btoo (contrasty|harsh|crunchy|hard)|\bsofter\b|\bflatter\b/, f => f.con /= 1.12, "less contrast"],
  [/\bmore fade\w*|\b(more )?matte\b|\blift(ed)? (the )?blacks|\bfaded\b|\bmilky/, f => f.lift += 0.04, "faded blacks"],
  [/\bdeeper blacks|\bless fade\w*|\btoo faded|\btoo milky|\bcrush(ed)? (the )?blacks/, f => f.lift -= 0.03, "deeper blacks"],
  [/\bstronger\b|\bmore (of it|of the look|like (it|the film|the reference))|\bpush (it|the look)|\bnot strong enough|\btoo subtle|\bintensif/, f => f.str += 0.25, "stronger look"],
  [/\bweaker\b|\bsubtler\b|\btoo strong|\btoo much\b|\btone (it )?down|\bless of (it|the look)|\bgentler/, f => f.str -= 0.25, "gentler look"],
];
function parseFix(text, f) {
  const hits = [];
  for (const part of text.toLowerCase().split(/,|;|\band\b|\bbut\b|\./)) {
    const k = /\b(a lot|way|much|very|really|loads|heaps)\b/.test(part) ? 2 : /\b(slightly|a bit|a little|a touch|tiny|bit)\b/.test(part) ? 0.5 : 1;
    for (const [re, fn, label] of FIXES) if (re.test(part)) { const g = FIX0(); fn(g); f.exp += g.exp * k; f.temp += g.temp * k; f.tint += g.tint * k; f.lift += g.lift * k; f.str += (g.str - 1) * k; f.sat *= Math.pow(g.sat, k); f.con *= Math.pow(g.con, k); hits.push((k === 2 ? "a lot " : k === .5 ? "a bit " : "") + label); break; }
  }
  f.str = Math.max(0, Math.min(2.5, f.str)); return hits;
}
function applyFix(p0, f) {
  const p = JSON.parse(JSON.stringify(p0)), k = f.str;
  if (k !== 1) {
    if (p.lgg) p.lgg = p.lgg.map((row, r) => row.map(v => r === 0 ? v * k : 1 + (v - 1) * k));
    if (p.lggSat != null) p.lggSat = 1 + (p.lggSat - 1) * k;
    for (const key of ["sat", "con", "hsat"]) if (p[key] != null) p[key] = 1 + (p[key] - 1) * k;
    for (const key of ["exp", "temp", "tint", "lift"]) if (p[key] != null) p[key] *= k;
    if (p.roll != null) p.roll = 1 + (p.roll - 1) * k;
    if (p.gam) p.gam = p.gam.map(v => 1 + (v - 1) * k);
    for (const key of ["sh", "hi"]) if (p[key]) p[key] = p[key].map(v => v * k);
    if (p.mat) p.mat = p.mat.map((row, r) => row.map((v, c) => (r === c ? 1 : 0) + (v - (r === c ? 1 : 0)) * k));
  }
  if (p.lgg) p.lggSat = (p.lggSat ?? 1) * f.sat; else p.sat = (p.sat ?? 1) * f.sat;
  p.con = (p.con ?? 1) * f.con; p.exp = (p.exp || 0) + f.exp; p.temp = (p.temp || 0) + f.temp; p.tint = (p.tint || 0) + f.tint; p.lift = Math.max(0, (p.lift || 0) + f.lift);
  for (const key of Object.keys(p)) if (typeof p[key] === "number") p[key] = +p[key].toFixed(4);
  return p;
}
function fixBox(holder, onChange) {
  const st = { f: FIX0(), hist: [] };
  holder.innerHTML = `<div class="fixbox"><b>${I("wand")} Not quite right? Tell it.</b><form class="row fixform"><input class="txt" placeholder="e.g. a bit more saturated, too exposed, warmer" style="flex:1" aria-label="Correct the look"><button class="btn" type="submit">Fix</button><button class="btn ghost fixundo" type="button" title="Undo the last fix" disabled>${I("undo")}</button><button class="btn ghost fixreset" type="button">Reset</button></form>
    <div class="chips">${["More saturated", "Less saturated", "Too exposed", "Too dark", "Warmer", "Cooler", "Too green", "Too magenta", "More contrast", "Less contrast", "More faded", "Deeper blacks", "Stronger", "Gentler"].map(t => `<button type="button" class="mini" data-fix="${t}">${t}</button>`).join("")}</div><p class="note fixmsg"></p></div>`;
  const inp = holder.querySelector("input"), msg = holder.querySelector(".fixmsg"), undoB = holder.querySelector(".fixundo");
  const run = t => { const before = JSON.stringify(st.f), hits = parseFix(t, st.f); if (!hits.length) { msg.textContent = `I didn't catch that. Try words like "more saturated", "too exposed", "warmer", "less contrast" or "stronger".`; return; }
    st.hist.push(before); undoB.disabled = false; msg.textContent = "Done: " + hits.join(", ") + "."; onChange(st.f); };
  holder.querySelector("form").addEventListener("submit", e => { e.preventDefault(); const t = inp.value.trim(); if (t) run(t); inp.value = ""; if (t) inp.placeholder = "Last: " + t; });
  holder.querySelector(".chips").addEventListener("click", e => { const b = e.target.closest("[data-fix]"); if (b) run(b.dataset.fix); });
  undoB.onclick = () => { if (!st.hist.length) return; st.f = JSON.parse(st.hist.pop()); undoB.disabled = !st.hist.length; msg.textContent = "Undone."; onChange(st.f); };
  holder.querySelector(".fixreset").onclick = () => { st.f = FIX0(); st.hist = []; undoB.disabled = true; msg.textContent = "Back to how it was made."; onChange(st.f); };
  return st;
}
// a video file gives its middle frame
async function asImage(file) {
  if (!(/^video\//.test(file.type) || /\.(mov|mp4|m4v|webm|mkv)$/i.test(file.name))) return file;
  const v = document.createElement("video"); v.muted = true; v.playsInline = true; v.src = URL.createObjectURL(file);
  await new Promise((r, j) => { v.onloadeddata = r; v.onerror = j; }); await new Promise(r => { v.addEventListener("seeked", r, { once: true }); v.currentTime = v.duration / 2; });
  const c = document.createElement("canvas"), s = Math.min(1, 1400 / Math.max(v.videoWidth, v.videoHeight)); c.width = Math.round(v.videoWidth * s); c.height = Math.round(v.videoHeight * s); c.getContext("2d").drawImage(v, 0, 0, c.width, c.height);
  return new Promise(r => c.toBlob(b => r(b), "image/jpeg", .92));
}
let sampleBmp = null; async function sample() { if (!sampleBmp) sampleBmp = await createImageBitmap(await (await fetch("photo_lighthouse.jpg")).blob()); return sampleBmp; }

// ---------------------------------------------------------------- 1. from a reference
let refPx = null, tgt = null, refResult = null, refFix = FIX0();
const refFinal = () => applyFix(refResult, refFix);
$("mkRef").onchange = async e => { let f = e.target.files[0]; if (!f) return; const name0 = f.name; f = await asImage(f); f.name || Object.defineProperty(f, "name", { value: name0 }); const r = await imgPixels(f); refPx = FSLMatch.samplePixels(r.data.data, 1600); $("mkRefImg").src = URL.createObjectURL(f); $("mkRefImg").closest(".refbox").classList.add("has"); if (!$("mkRefName").value) $("mkRefName").value = f.name.replace(/\.[^.]+$/, "").slice(0, 30) + " look"; ready(); };
$("mkTgt").onchange = async e => { let f = e.target.files[0]; if (!f) return; f = await asImage(f); tgt = await imgPixels(f); tgt.px = FSLMatch.samplePixels(tgt.data.data, 1600); $("mkTgtImg").src = URL.createObjectURL(f); $("mkTgtImg").closest(".refbox").classList.add("has"); ready(); };
const ready = () => { $("mkRun").disabled = !(refPx && tgt); $("mkRefMsg").textContent = refPx && tgt ? "Ready: press Create." : refPx ? "Now add your photo." : tgt ? "Now add a photo shot on the film." : ""; };
$("mkRun").onclick = async () => {
  $("mkRun").disabled = true; $("mkRun").classList.add("busy"); $("mkRefMsg").textContent = "Fitting…";
  const opt = { threshold: 4, whiteTol: 5, shadowTol: 10, hueTol: 10, attempts: 6, rounds: 2 };
  const res = await FSLMatch.run(tgt.px, refPx, opt, (r, all) => { $("mkRefMsg").textContent = `Attempt ${all.length} of up to ${opt.attempts * opt.rounds} · best so far ${Math.min(...all.filter(x => x.g.ok).map(x => x.m.score), Infinity).toFixed(1)}`; });
  const th = res.best.th;
  refResult = { lgg: [th.slice(0, 3).map(v => +v.toFixed(4)), th.slice(3, 6).map(v => +v.toFixed(4)), th.slice(6, 9).map(v => +v.toFixed(4))], lggSat: +th[9].toFixed(4) };
  refFix = FIX0(); $("mkRefView").innerHTML = `<div class="mkba"></div><div class="mkfix"></div>`;
  const sv = splitView($("mkRefView").querySelector(".mkba"), tgt.bmp, refFinal);
  fixBox($("mkRefView").querySelector(".mkfix"), f => { refFix = f; sv.update(); });
  $("mkRefMsg").textContent = `Done: difference ${res.best.m.score.toFixed(1)} (started at ${res.base.m.score.toFixed(1)}), best of ${res.all.length} attempts. Whites stay neutral and no hue rotates more than 10°.`;
  $("mkRefAct").hidden = false; $("mkRun").disabled = false; $("mkRun").classList.remove("busy");
};
$("mkRefSave").onclick = async () => { const name = ($("mkRefName").value || "My reference look").trim().slice(0, 40);
  await FSLData.addMine({ id: "my-" + slug(name) + "-" + Date.now().toString(36).slice(-4), name, desc: "Made from your reference photo with the Film Stock Lab matcher.", p: refFinal(), grain: 0.25, halation: 0.1, process: "From a reference" });
  $("mkRefMsg").textContent = `Saved "${name}" to My Stocks. It's now in the Studio's film list, the PowerGrade looks and the stock room.`; renderMine(); };
$("mkRefCube").onclick = () => save(($("mkRefName").value || "My reference look").replace(/[^A-Za-z0-9 ._-]/g, "") + ".cube", FSL.cubeText($("mkRefName").value || "My look", FSL.buildLUT(refFinal(), 33), 33), $("mkRefMsg"));

// ---------------------------------------------------------------- 2. from a name (deterministic rules, no AI)
const BRANDS = [["kodak", /\bkodak|eastman|kodachrome|ektachrome|ektar|portra|tri-?x|t-?max|vision ?3?\b/], ["fujifilm", /\bfuji(film)?|velvia|provia|superia|astia|eterna|c200|pro ?400h|natura|acros\b/], ["ilford", /\bilford|hp5|fp4|delta|pan ?f|xp2\b/],
  ["agfa", /\bagfa|vista|precisa|apx|ultra\b/], ["lomography", /\blomo(graphy)?|lomochrome|redscale|metropolis|purple\b/], ["cinestill", /\bcinestill|800t|50d\b/], ["polaroid", /\bpolaroid|instax|instant\b/],
  ["harman", /\bharman|phoenix|kentmere\b/], ["foma", /\bfoma(pan)?\b/], ["konica", /\bkonica|centuria|impresa\b/], ["rollei", /\brollei\b/], ["ferrania", /\bferrania|solaris|p30\b/], ["orwo", /\borwo\b/]];
const FAMILY = ["portra", "gold", "ektar", "ultramax", "colorplus", "ektachrome", "kodachrome", "vision3", "tri-x", "t-max", "velvia", "provia", "superia", "astia", "eterna", "c200", "pro 400h", "natura", "acros", "hp5", "fp4", "delta", "pan f", "xp2", "vista", "precisa", "apx", "ultra", "lomochrome", "metropolis", "purple", "redscale", "800t", "50d", "phoenix", "kentmere", "fomapan", "centuria", "impresa", "solaris", "aerochrome"];
const BRAND_BASE = { kodak: "kodak-portra-400", fujifilm: "fuji-superia-400", ilford: "ilford-hp5", agfa: "agfa-vista-200", lomography: "lomo-cn800", cinestill: "cinestill-800t", polaroid: "polaroid-600", harman: "harman-phoenix-ii-200", foma: "fomapan-400", konica: "kodak-portra-400", rollei: "ilford-hp5", ferrania: "kodak-ektachrome-e100", orwo: "ilford-hp5" };
const titleCase = s => s.replace(/\b([a-z])/g, m => m.toUpperCase()).replace(/\b(Iso|Bw|B&w|Ir)\b/g, m => m.toUpperCase());
function numIso(s) { const m = String(s.iso || "").match(/\d+/); return m ? +m[0] : 200; }
function generate(text) {
  const t = " " + text.toLowerCase().replace(/[“”"]/g, "").replace(/\b(make|me|one|a|an|for|please|film|stock|emulation|look|like|new|create|generate|of)\b/g, " ").replace(/\s+/g, " ").trim() + " ";
  if (t.trim().length < 2) return { error: "Type the name of a film, e.g. Kodak Gold 400." };
  const brand = (BRANDS.find(([, re]) => re.test(t)) || [null])[0], fam = FAMILY.find(f => t.includes(" " + f) || t.includes(f + " ")), isoM = t.match(/\b(\d{2,4})(?:[dt]\b|\b)/), iso = isoM ? +isoM[1] : null;
  const flags = { expired: /\bexpired\b|\bold\b|out of date|\bvintage\b/.test(t), push: /push(ed)?/.test(t), pull: /pull(ed)?/.test(t), cross: /cross|x-?pro/.test(t), bw: /\bb ?& ?w\b|\bbw\b|black and white|mono(chrome)?|\bpan\b|hp5|fp4|delta|tri-?x|t-?max|acros|apx|fomapan|kentmere|xp2/.test(t), slide: /slide|chrome|reversal|e-?6/.test(t), tung: /tungsten|\b\d+t\b|\bnight\b/.test(t), ir: /infra ?red|\bir\b/.test(t), red: /redscale/.test(t) };
  // 1. already in the lab?
  const words = t.trim().split(" ").filter(w => !/^\d+$/.test(w) && w.length > 1);
  const exact = DATA.stocks.find(s => { const n = s.name.toLowerCase(); return words.length && words.every(w => n.includes(w)) && (!iso || n.includes(String(iso))) && !flags.expired && !flags.push && !flags.pull && !flags.cross; });
  if (exact) return { exists: exact };
  // 2. closest real stock: same brand + family, nearest ISO
  let pool = DATA.stocks.filter(s => s.cat !== "mine" && s.cat !== "movie");
  if (fam) { const f = pool.filter(s => s.name.toLowerCase().includes(fam)); if (f.length) pool = f; }
  if (brand) { const b = pool.filter(s => (s.maker || "").toLowerCase().includes(brand) || s.name.toLowerCase().includes(brand)); if (b.length) pool = b; }
  if (flags.bw) { const b = pool.filter(s => s.p.mode === "bw"); pool = b.length ? b : DATA.stocks.filter(s => s.p.mode === "bw"); } else { const c = pool.filter(s => s.p.mode !== "bw"); if (c.length) pool = c; }
  if (!fam && !brand && !flags.bw) pool = [DATA.stocks.find(s => s.id === "kodak-portra-400")];
  if (!fam && brand && BRAND_BASE[brand] && !flags.bw) { const bb = DATA.stocks.find(s => s.id === BRAND_BASE[brand]); if (bb) pool = [bb, ...pool]; }
  const base = iso ? pool.slice().sort((a, b) => Math.abs(Math.log2(numIso(a) / iso)) - Math.abs(Math.log2(numIso(b) / iso)))[0] : pool[0];
  const p = JSON.parse(JSON.stringify(base.p)), notes = [];
  const mul = (k, f, d = 1) => p[k] = +((p[k] ?? d) * f).toFixed(4), add = (k, v, d = 0) => p[k] = +((p[k] ?? d) + v).toFixed(4);
  let grain = base.grain;
  const bIso = numIso(base);
  if (iso && iso !== bIso) { const d = Math.log2(iso / bIso); grain = Math.max(0, Math.min(1, grain + 0.09 * d)); mul("con", 1 - 0.025 * d); if (p.mode !== "bw") mul("sat", 1 - 0.03 * d); add("lift", 0.004 * Math.max(0, d)); notes.push(d > 0 ? `faster (ISO ${iso}): more grain, a little softer` : `slower (ISO ${iso}): finer grain, a little crisper`); }
  if (flags.expired) { add("lift", 0.06); p.roll = +((p.roll ?? 1) * 0.93).toFixed(4); if (p.mode !== "bw") { mul("sat", 0.78); add("tint", 0.25); p.gam = (p.gam || [1, 1, 1]).map((v, i) => +(v * [0.96, 1.02, 1.08][i]).toFixed(4)); } mul("con", 0.9); grain = Math.min(1, grain + 0.15); notes.push("expired: faded blacks, colour drift, more grain"); }
  if (flags.push) { mul("con", 1.22); grain = Math.min(1, grain + 0.2); notes.push("pushed: more contrast and grain"); }
  if (flags.pull) { mul("con", 0.84); add("lift", 0.03); grain = Math.max(0, grain - 0.1); notes.push("pulled: softer, lower contrast"); }
  if (flags.slide && !/chrome|slide/.test(base.name.toLowerCase())) { mul("con", 1.15); if (p.mode !== "bw") mul("sat", 1.15); notes.push("slide-film punch"); }
  if (flags.tung && !/\d+t\b/.test(base.name.toLowerCase())) { add("temp", -0.45); notes.push("tungsten balance: cooler"); }
  if (flags.cross && p.mode !== "bw") { p.gam = (p.gam || [1, 1, 1]).map((v, i) => +(v * [1.02, 0.9, 1.18][i]).toFixed(4)); mul("con", 1.3); mul("sat", 1.3); p.sh = [-.02, .02, .06]; p.hi = [.04, .06, -.06]; notes.push("cross-processed: acid colours, hard contrast"); }
  if (flags.red && p.mode !== "bw") { p.mat = [[0.85, 0.55, -0.4], [0.15, 0.6, 0.25], [-0.05, 0.25, 0.8]]; p.gam = [0.85, 1.1, 1.9]; notes.push("redscale"); }
  if (flags.ir && p.mode !== "bw" && p.mode !== "aero") { p.mat = [[0.1, 1.05, -0.15], [0.9, 0.1, 0.0], [-0.05, 0.25, 0.8]]; notes.push("false-colour infrared channel swap"); }
  const nameWords = text.replace(/\b(make|me|one|a|an|for|please|film|stock|emulation|create|generate)\b/gi, " ").replace(/\s+/g, " ").trim();
  return { stock: { id: "gen-" + slug(nameWords) + "-" + Date.now().toString(36).slice(-4), name: titleCase(nameWords.toLowerCase()), desc: `Generated by the lab from ${base.name}${notes.length ? ": " + notes.join("; ") : ""}. An estimate built from the words you typed, not an official profile.`, p, grain: +grain.toFixed(2), halation: base.halation, iso: iso ? String(iso) : base.iso, process: base.process, years: "Generated" }, base };
}
let gen = null;
async function runName(text) {
  const r = generate(text), out = $("mkNameOut");
  if (r.error) { out.innerHTML = `<p class="note">${esc(r.error)}</p>`; return; }
  if (r.exists) { out.innerHTML = `<div class="gen">${FSLPacket.svg(r.exists)}<div><b>${esc(r.exists.name)}</b> is already in the lab.</div><button class="btn" type="button" id="mkOpen">${I("eye")} Open it</button></div>`;
    $("mkOpen").onclick = () => document.querySelector(`#list .card[data-id="${CSS.escape(r.exists.id)}"]`)?.click() || (window.FSLStudio && FSLStudio.setState({ stock: r.exists.id }), FSLTabs.show("studio")); return; }
  gen = r.stock;
  out.innerHTML = `<div class="gen">${FSLPacket.svg(Object.assign({ cat: "everyday" }, gen))}<div><b>${esc(gen.name)}</b><p class="note" style="margin:2px 0">${esc(gen.desc)}</p></div></div><div class="mkba" id="mkGenView"></div><div class="mkfix" id="mkGenFix"></div>
    <div class="row"><button class="btn" type="button" id="mkGenSave">${I("plus")} Save to My Stocks</button><button class="btn ghost" type="button" id="mkGenCube">${I("download")} .cube</button></div><p class="note" id="mkGenMsg"></p>`;
  const gp0 = gen.p; let gfix = FIX0(); const gFinal = () => applyFix(gp0, gfix);
  const gsv = splitView($("mkGenView"), tgt ? tgt.bmp : await sample(), gFinal);
  fixBox($("mkGenFix"), f => { gfix = f; gen.p = gFinal(); gsv.update(); });
  $("mkGenSave").onclick = async () => { await FSLData.addMine(gen); $("mkGenMsg").textContent = `Saved "${gen.name}" to My Stocks.`; renderMine(); };
  $("mkGenCube").onclick = () => save(gen.name.replace(/[^A-Za-z0-9 ._-]/g, "") + ".cube", FSL.cubeText(gen.name, FSL.buildLUT(gen.p, 33), 33), $("mkGenMsg"));
}
$("mkNameForm").addEventListener("submit", e => { e.preventDefault(); const v = $("mkName").value.trim(); if (v) runName(v); $("mkName").value = ""; $("mkName").placeholder = v ? `Last: ${v}` : $("mkName").placeholder; });
$("mkIdeas").addEventListener("click", e => { const b = e.target.closest("[data-idea]"); if (b) runName(b.dataset.idea); });
function renderMine() {
  const m = FSLData.mine();
  $("mkMine").innerHTML = m.length ? `<ul class="minelist">${m.map(s => `<li>${FSLPacket.svg(Object.assign({ cat: "everyday" }, s))}<span>${esc(s.name)}</span><button class="mini" data-studio="${esc(s.id)}" title="Use in Studio">${I("camera")}</button><button class="mini" data-del="${esc(s.id)}" title="Delete">${I("x")}</button></li>`).join("")}</ul>` : `<p class="note">Nothing yet. Stocks you make are kept in this browser.</p>`;
}
$("mkMine").addEventListener("click", async e => { const d = e.target.closest("[data-del]"), u = e.target.closest("[data-studio]");
  if (d) { await FSLData.removeMine(d.dataset.del); renderMine(); }
  if (u) { FSLStudio.setState({ stock: u.dataset.studio, useCustom: false, noFilm: false }); FSLTabs.show("studio"); } });
(async () => { DATA = await FSLData.load(); renderMine(); })();
window.FSLMaker = { generate, runName };
}
