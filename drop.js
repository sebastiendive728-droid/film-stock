// Film Stock Lab: drag and drop onto every upload box.
// Any <label for="a file input">, or any element with data-drop="inputId", accepts dropped files and hands them to that input,
// so the tool's normal "change" handler runs. A file dropped anywhere else goes to the upload for the tab you're on.
(() => {
  const isFileInput = el => el && el.tagName === "INPUT" && el.type === "file";
  function targetFor(node) {
    const z = node && node.closest && node.closest("[data-drop], label[for]");
    if (!z) return null;
    const inp = document.getElementById(z.dataset.drop || z.htmlFor);
    return isFileInput(inp) ? { zone: z, input: inp } : null;
  }
  const accepts = (inp, f) => {
    const a = (inp.accept || "").split(",").map(s => s.trim()).filter(Boolean);
    if (!a.length) return true;
    return a.some(t => t.endsWith("/*") ? f.type.startsWith(t.slice(0, -1)) : t.startsWith(".") ? f.name.toLowerCase().endsWith(t.toLowerCase()) : f.type === t)
      || (/\.(mov|mp4|m4v|mkv|webm)$/i.test(f.name) && a.includes("video/*"));
  };
  function give(inp, files) {
    const ok = [...files].filter(f => accepts(inp, f));
    if (!ok.length) return false;
    const dt = new DataTransfer(); (inp.multiple ? ok : ok.slice(0, 1)).forEach(f => dt.items.add(f));
    inp.files = dt.files; inp.dispatchEvent(new Event("change", { bubbles: true }));
    return true;
  }
  const TAB_INPUT = { top: "upload", studio: "sUp", powergrade: "pgMedia", explore: "roomUp" };
  let lit = null;
  const light = z => { if (lit && lit !== z) lit.classList.remove("drop"); lit = z; if (z) z.classList.add("drop"); };
  const hasFiles = e => e.dataTransfer && [...e.dataTransfer.types].includes("Files");
  document.addEventListener("dragover", e => {
    if (!hasFiles(e)) return;
    e.preventDefault(); // never let the browser open the file instead
    const t = targetFor(e.target); light(t ? t.zone : null);
    document.body.classList.toggle("dropping", !t);
  });
  document.addEventListener("dragleave", e => { if (!e.relatedTarget) { light(null); document.body.classList.remove("dropping"); } });
  document.addEventListener("drop", e => {
    if (!hasFiles(e)) return;
    light(null); document.body.classList.remove("dropping");
    if (e.defaultPrevented) return; // a viewer already handled it
    e.preventDefault();
    const t = targetFor(e.target), files = e.dataTransfer.files;
    if (t) { give(t.input, files); return; }
    const id = window.FSLTabs && TAB_INPUT[FSLTabs.current], inp = id && document.getElementById(id);
    if (inp) give(inp, files);
  });
  window.FSLDrop = { give };
})();
