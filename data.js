// Shared stock data for every part of the site, plus "My Stocks" that you make yourself (kept in this browser).
window.FSLData = (() => {
  const KEY = "fsl-mystocks"; let p = null;
  const mine = () => { try { return JSON.parse(localStorage.getItem(KEY) || "[]"); } catch { return []; } };
  function inject(d) {
    d.stocks = d.stocks.filter(s => s.cat !== "mine"); d.cats = d.cats.filter(c => c[0] !== "mine");
    const m = mine(); if (m.length) { d.cats.push(["mine", "My Stocks"]); d.stocks.push(...m); }
  }
  function load() { if (!p) p = fetch("data.json").then(r => r.json()).then(d => { inject(d); return d; }); return p; }
  async function addMine(st) {
    const m = mine().filter(x => x.id !== st.id); m.push(Object.assign({ cat: "mine", maker: "You", iso: "—", process: "Custom", years: "Made today", status: "My stock", trending: false, tags: ["custom"], best: "Anything", grain: 0.25, halation: 0.1, vibes: ["Mine"], tier: "Medium" }, st));
    try { localStorage.setItem(KEY, JSON.stringify(m)); } catch {} inject(await load()); dispatchEvent(new CustomEvent("fsl:mystocks", { detail: st }));
  }
  async function removeMine(id) { try { localStorage.setItem(KEY, JSON.stringify(mine().filter(x => x.id !== id))); } catch {} inject(await load()); dispatchEvent(new CustomEvent("fsl:mystocks", { detail: { id } })); }
  return { load, addMine, removeMine, mine };
})();
