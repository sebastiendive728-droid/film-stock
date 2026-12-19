// Film Stock Lab: the stock room holds every building block, not just films.
// Films, cameras (film and digital), lenses, darkroom processes, colour shifts, pixel styles, scanners and frames,
// each previewed on the same photo (a sample, or yours). Tap a card to add it to your Studio look, tap again to take it off.
(() => {
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const I = n => `<svg class="i"><use href="#i-${n}"/></svg>`;
  const F = () => window.FSLStudio;
  // a clean base so each card shows only its own effect
  const BASE = { cam: "canon-ae1", noFilm: true, grain: 0, hal: 0, dirt: false, scanner: "none", frame: "none", lens: "none", dev: "standard", color: "none", pixel: "none", date: false, rings: false, caption: "" };
  const SECTIONS = [
    { id: "films", name: "Films", icon: "film" },
    { id: "cam", name: "Cameras", icon: "camera", list: () => F().CAMS, sub: c => `${c.year < 1900 ? "Classic" : c.year} · ${c.fmt === "digital" ? "digital" : c.multi ? "multi-lens" : (c.fmt || "film")}`,
      state: c => c.fmt === "digital" || c.digital ? { cam: c.id, noFilm: true } : { cam: c.id, noFilm: false, stock: c.film, grain: 25 },
      filters: [["all", "All"], ["film", "Film cameras"], ["digital", "Digital & odd devices"], ["multi", "Multi-lens"]], filt: (c, f) => f === "all" || (f === "digital" ? (c.fmt === "digital" || c.digital) : f === "multi" ? !!c.multi : !(c.fmt === "digital" || c.digital)),
      blurb: "Every camera has its own format, optics and quirks. Digital devices (receipt printer, console cam, CCTV…) skip film entirely." },
    { id: "lens", name: "Lenses", icon: "aperture", list: () => F().LENSES.filter(o => o.id !== "none"), state: o => ({ lens: o.id, lensAmt: 75 }), blurb: "Lens tricks and filters. In the Studio, tick Combine in the Lens tab to stack up to four." },
    { id: "dev", name: "Darkroom", icon: "drop", list: () => F().DEV.filter(o => o.id !== "standard"), state: o => ({ dev: o.id, noFilm: false, stock: "kodak-portra-400" }), blurb: "Development and printing processes, from cyanotype to lith and cross-processing. Combine them in the Studio's Develop tab." },
    { id: "color", name: "Colour", icon: "sparkle", list: () => F().COLORS.filter(o => o.id !== "none"), state: o => ({ color: o.id, colorAmt: 100 }), blurb: "Colour shifts that sit on top of the film. Every one is global: no colour keying." },
    { id: "pixel", name: "Pixel & print", icon: "grid", list: () => F().PIXELS.filter(o => o.id !== "none"), state: o => ({ pixel: o.id }), blurb: "Retro screens, dithers and print textures." },
    { id: "scanner", name: "Scanners", icon: "scan", list: () => F().SCANNERS.filter(o => o.id !== "none"), state: o => ({ scanner: o.id, noFilm: false, stock: "kodak-portra-400" }), blurb: "How the negative was digitised: lab scanners, drum scans, camera scans and old minilab prints." },
    { id: "frame", name: "Frames", icon: "image", list: () => F().FRAMES.filter(o => o.id !== "auto" && o.id !== "none"), state: o => ({ frame: o.id, noFilm: false, stock: "kodak-portra-400" }), blurb: "How the picture is presented: film edges, slide mounts, instant prints, contact sheets." },
  ];
  let sec = "films", filt = "all", q = "", photoKey = "lighthouse", srcIm = null;
  const cache = new Map();

  // ---- section tabs
  function counts(s) { try { return s.list ? s.list().length : (window.FSLData && FSLData._n) || ""; } catch { return ""; } }
  function renderTabs() {
    $("roomTabs").innerHTML = SECTIONS.map(s => `<button type="button" role="tab" data-sec="${s.id}" aria-selected="${s.id === sec}">${I(s.icon)} ${s.name} <b>${s.id === "films" ? filmCount : counts(s)}</b></button>`).join("");
  }
  let filmCount = "";
  function show(id) {
    sec = id; filt = "all"; q = ""; renderTabs();
    $("filmRoom").hidden = id !== "films"; $("nodeRoom").hidden = id === "films";
    if (id !== "films") renderNodes();
  }
  $("roomTabs").addEventListener("click", e => { const b = e.target.closest("[data-sec]"); if (b) show(b.dataset.sec); });

  // ---- node grid
  const obs = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { obs.unobserve(e.target); queue.push(e.target); pump(); } }), { rootMargin: "250px" });
  const queue = []; let pumping = false;
  function pump() {
    if (pumping) return; pumping = true;
    const step = () => {
      const c = queue.shift(); if (!c) { pumping = false; return; }
      if (c.isConnected) draw(c);
      setTimeout(step, 0);
    };
    step();
  }
  function draw(c) {
    if (!srcIm || !F() || !F().ready) { setTimeout(() => { queue.push(c); pump(); }, 300); return; }
    const s = SECTIONS.find(x => x.id === c.dataset.g), o = s.list().find(x => x.id === c.dataset.v), key = photoKey + "|" + s.id + "|" + o.id;
    let r = cache.get(key);
    if (!r) { try { r = F().renderWith(Object.assign({}, BASE, s.state(o), { seed: 7 }), srcIm, 300); cache.set(key, r); } catch (e) { console.warn(e); return; } }
    const sc = Math.min(1, 300 / r.width); c.width = Math.round(r.width * sc); c.height = Math.round(r.height * sc); c.getContext("2d").drawImage(r, 0, 0, c.width, c.height);
  }
  function renderNodes() {
    const s = SECTIONS.find(x => x.id === sec), words = q.toLowerCase().split(/\s+/).filter(Boolean);
    const L = s.list().filter(o => (!s.filt || s.filt(o, filt)) && words.every(w => (o.name + " " + (o.d || o.desc || "")).toLowerCase().includes(w)));
    $("nodeRoom").innerHTML = `<div class="nodehead"><p class="note">${esc(s.blurb)} Tap a card to add it to your Studio look; tap it again to take it off.</p>
        <input class="search" id="nodeQ" type="search" placeholder="Search ${esc(s.name.toLowerCase())}" value="${esc(q)}" style="max-width:240px"><button type="button" class="btn" data-nav="studio">${I("camera")} Open the Studio</button></div>
      ${s.filters ? `<div class="cats sub">${s.filters.map(([k, n]) => `<button class="seg small" data-nf="${k}" aria-pressed="${k === filt}">${n}</button>`).join("")}</div>` : ""}
      <div class="nodegrid">${L.map(o => `<button type="button" class="ncard" data-g="${s.id}" data-v="${esc(o.id)}" aria-pressed="${F().isActive(s.id, o.id)}"><canvas width="300" height="200" data-g="${s.id}" data-v="${esc(o.id)}"></canvas>
        <h3>${esc(o.name)}</h3><p>${esc(s.sub ? s.sub(o) : (o.d || ""))}</p><p class="on">✓ In your Studio look</p></button>`).join("") || `<p class="note">Nothing matches "${esc(q)}".</p>`}</div>`;
    $("nodeRoom").querySelectorAll("canvas").forEach(c => obs.observe(c));
  }
  $("nodeRoom").addEventListener("input", e => { if (e.target.id === "nodeQ") { q = e.target.value; const pos = e.target.selectionStart; renderNodes(); const n = $("nodeQ"); n.focus(); n.setSelectionRange(pos, pos); } });
  $("nodeRoom").addEventListener("click", e => {
    const f = e.target.closest("[data-nf]"); if (f) { filt = f.dataset.nf; renderNodes(); return; }
    const c = e.target.closest(".ncard"); if (!c || !F()) return;
    F().applyNode(c.dataset.g, c.dataset.v);
    const s = SECTIONS.find(x => x.id === c.dataset.g);
    // the Studio may switch other cards off (only one camera / scanner / frame unless you combine), so refresh every state
    $("nodeRoom").querySelectorAll(".ncard").forEach(x => x.setAttribute("aria-pressed", F().isActive(x.dataset.g, x.dataset.v)));
    const on = F().isActive(c.dataset.g, c.dataset.v), name = c.querySelector("h3").textContent;
    toast(on ? `${name} added to your Studio look` : `${name} taken off`, on);
  });
  function toast(t, on) { let el = $("roomToast"); if (!el) { el = document.createElement("div"); el.id = "roomToast"; el.className = "roomtoast"; document.body.appendChild(el); }
    el.innerHTML = `${esc(t)} ${on ? `<button type="button" class="mini" data-nav="studio">See it in the Studio</button>` : ""}`; el.classList.add("show"); clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove("show"), 2600); }

  // ---- the preview photo (sample or yours) for films and nodes alike
  const PICS = ["lighthouse", "barn", "portrait", "parrots", "beach", "lake", "flowers", "harbour", "town", "chart"];
  function renderPics() { const avail = (window.FSL_PHOTOS || []).map(p => p[0]);
    $("roomPics").innerHTML = PICS.filter(p => avail.includes(p)).map(p => `<button type="button" data-pic="${p}" aria-pressed="${p === photoKey}" title="${p}"><img src="photo_${p}.jpg" alt="${p}" loading="lazy"></button>`).join("")
      + (/^u/.test(photoKey) ? `<button type="button" aria-pressed="true" title="Your photo"><img id="roomMine" alt="Your photo"></button>` : ""); }
  async function usePhoto(blob, key, label) {
    photoKey = key; cache.clear();
    const bmp = await createImageBitmap(blob);
    await window.FSLRoomPhoto(bmp, key);
    const wait = () => F() && F().loadImg ? Promise.resolve() : new Promise(r => setTimeout(() => r(wait()), 100));
    await wait(); srcIm = await F().loadImg(blob);
    renderPics(); if (/^u/.test(key)) { const m = $("roomMine"); if (m) m.src = URL.createObjectURL(blob); }
    $("roomPhotoMsg").textContent = label ? `Every preview now uses ${label}.` : "";
    if (sec !== "films") renderNodes();
  }
  $("roomPics").addEventListener("click", async e => { const b = e.target.closest("[data-pic]"); if (!b) return; usePhoto(await (await fetch(`photo_${b.dataset.pic}.jpg`)).blob(), b.dataset.pic, ""); });
  async function frameOf(file) {
    const v = document.createElement("video"); v.muted = true; v.playsInline = true; v.src = URL.createObjectURL(file);
    await new Promise((res, rej) => { v.onloadeddata = res; v.onerror = rej; });
    await new Promise(r => { v.addEventListener("seeked", r, { once: true }); v.currentTime = Math.min(v.duration / 2, 2); });
    const c = document.createElement("canvas"), s = Math.min(1, 1400 / Math.max(v.videoWidth, v.videoHeight)); c.width = Math.round(v.videoWidth * s); c.height = Math.round(v.videoHeight * s);
    c.getContext("2d").drawImage(v, 0, 0, c.width, c.height); URL.revokeObjectURL(v.src); return new Promise(r => c.toBlob(r, "image/jpeg", .92));
  }
  $("roomUp").onchange = async e => {
    const f = e.target.files[0]; e.target.value = ""; if (!f) return;
    try { const isVid = /^video\//.test(f.type) || /\.(mov|mp4|m4v|webm|mkv)$/i.test(f.name); await usePhoto(isVid ? await frameOf(f) : f, "u" + Date.now(), isVid ? `a frame from ${f.name}` : f.name); }
    catch { $("roomPhotoMsg").textContent = `${f.name} couldn't be opened.`; }
  };
  // refresh the "in your Studio look" ticks whenever you come back to the room
  addEventListener("fsl:tab", e => { if (e.detail === "explore" && sec !== "films" && F()) $("nodeRoom").querySelectorAll(".ncard").forEach(x => x.setAttribute("aria-pressed", F().isActive(x.dataset.g, x.dataset.v))); });

  (async () => {
    renderPics();
    const D = await FSLData.load(); filmCount = D.stocks.length; renderTabs();
    addEventListener("fsl:mystocks", async () => { filmCount = (await FSLData.load()).stocks.length; renderTabs(); });
    const wait = () => F() && F().loadImg ? Promise.resolve() : new Promise(r => setTimeout(() => r(wait()), 100));
    await wait(); srcIm = await F().loadImg("photo_lighthouse.jpg");
  })();
  window.FSLRoom = { show, get section() { return sec; } };
})();
