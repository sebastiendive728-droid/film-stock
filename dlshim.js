// Film Stock Lab: downloads that work anywhere. On claude.ai the page uses its downloads feature;
// on any other host (or if that feature isn't offered) files go straight to the browser's own download.
(() => {
  const browserSave = {
    async save({ filename, data }) {
      const blob = data instanceof Blob ? data : new Blob([data], { type: typeof data === "string" ? "text/plain" : "application/octet-stream" });
      const url = URL.createObjectURL(blob), a = document.createElement("a");
      a.href = url; a.download = filename; a.rel = "noopener"; a.style.display = "none";
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    }
  };
  const host = window.claude, orig = host && typeof host.use === "function" ? host.use.bind(host) : null;
  const use = async name => {
    if (name !== "downloads") { if (orig) return orig(name); throw new Error("not available"); }
    if (!orig) return browserSave;
    try { const d = await Promise.race([orig(name), new Promise((_, j) => setTimeout(() => j(new Error("timeout")), 2500))]); return d && d.save ? d : browserSave; }
    catch { return browserSave; }
  };
  try { if (host) host.use = use; else window.claude = { use }; } catch { try { window.claude = Object.assign(Object.create(host || {}), { use }); } catch {} }
  window.FSLBrowserSave = browserSave;
})();
