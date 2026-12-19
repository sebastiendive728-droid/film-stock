// Film Stock Lab: tiny generic film packets. Original, brand-free illustrations: colours come from each look itself,
// the box shape from the format (35mm box + canister, cinema tin, instant pack). No real packaging is reproduced.
const FSLPacket = (() => {
  const hex = v => "#" + v.map(c => Math.round(Math.max(0, Math.min(1, c)) * 255).toString(16).padStart(2, "0")).join("");
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  const cache = new Map();
  function palette(s) {
    const ap = v => FSL.apply(v, s.p);
    const main = ap([0.86, 0.52, 0.2]), deep = ap([0.12, 0.2, 0.42]), pale = ap([0.95, 0.93, 0.88]);
    const lum = c => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    return { main: hex(main), mainD: hex(mix(main, [0, 0, 0], 0.35)), deep: hex(deep), pale: hex(pale), ink: lum(main) > 0.55 ? "#141418" : "#ffffff" };
  }
  function svg(s) {
    if (cache.has(s.id)) return cache.get(s.id);
    const P = palette(s), iso = String(s.iso).replace(/[^0-9/]/g, "").split("/")[0].slice(0, 4) || "—";
    const proc = (s.process || "").split(/[ /,]/)[0].slice(0, 6), uid = "pk" + s.id.replace(/[^a-z0-9]/gi, "");
    let body;
    if (s.cat === "instant") {
      body = `<rect x="6" y="12" width="52" height="40" rx="4" fill="${P.main}"/><rect x="6" y="12" width="52" height="8" rx="4" fill="${P.mainD}"/>
        <rect x="12" y="24" width="40" height="22" rx="2" fill="${P.pale}"/><rect x="14" y="26" width="36" height="14" fill="${P.deep}"/>
        <text x="32" y="19" font-size="6" font-weight="800" text-anchor="middle" fill="${P.ink}">${iso}</text>`;
    } else if (s.cat === "cinema" || s.cat === "movie" || s.cat === "rich") {
      body = `<ellipse cx="32" cy="42" rx="26" ry="9" fill="${P.mainD}"/><rect x="6" y="28" width="52" height="14" fill="${P.mainD}"/><ellipse cx="32" cy="28" rx="26" ry="9" fill="${P.main}"/>
        <ellipse cx="32" cy="28" rx="18" ry="6" fill="none" stroke="${P.pale}" stroke-opacity=".7"/><ellipse cx="32" cy="28" rx="5" ry="2" fill="${P.deep}"/>
        <rect x="14" y="33" width="36" height="7" rx="1" fill="${P.pale}"/><text x="32" y="38.8" font-size="5" font-weight="800" text-anchor="middle" fill="#141418">${s.cat === "cinema" ? proc || "35MM" : "LOOK"}</text>`;
    } else {
      body = `<path d="M8 18 L40 12 L56 18 L24 24 Z" fill="${P.pale}"/><path d="M8 18 L24 24 L24 56 L8 50 Z" fill="${P.mainD}"/><path d="M24 24 L56 18 L56 50 L24 56 Z" fill="${P.main}"/>
        <path d="M24 38 L56 32 L56 40 L24 46 Z" fill="${P.deep}"/><text x="40" y="31" font-size="9" font-weight="900" text-anchor="middle" fill="${P.ink}" transform="rotate(-10 40 31)">${iso}</text>
        <g transform="translate(2 34)"><rect x="0" y="4" width="14" height="22" rx="2" fill="#2a2a30"/><rect x="0" y="8" width="14" height="14" fill="${P.main}"/><rect x="4" y="0" width="6" height="5" rx="1" fill="#2a2a30"/><rect x="13" y="10" width="7" height="9" fill="#5a4630"/></g>`;
    }
    const out = `<svg class="packet" viewBox="0 0 64 64" role="img" aria-label="Illustrated ${esc(s.name)} packet"><defs><linearGradient id="${uid}" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity=".0"/><stop offset=".5" stop-color="#fff" stop-opacity=".25"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>${body}<rect x="0" y="0" width="64" height="64" fill="url(#${uid})" opacity=".6"/></svg>`;
    cache.set(s.id, out); return out;
  }
  const esc = t => String(t).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  return { svg };
})();
