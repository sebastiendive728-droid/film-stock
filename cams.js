// Film Stock Lab Studio: camera models, film canisters, animations and synthesized sounds.
// Everything is drawn with SVG/CSS and animated in code.
const FSLCams = (() => {
  // ---------------------------------------------------------------- camera catalogue
  // o = optics: vig (vignette), soft (edge softness), dist (barrel), ca (chromatic), leak (light leaks), flash, circle
  const CAMERAS = [
    { id: "canon-ae1", name: "Canon AE-1", year: 1976, kind: "slr", c1: "#1c1c1e", c2: "#c9c9cc", c3: "#d9d9dc", brand: "Canon", fmt: "35", aspect: 1.5, frame: "rebate", film: "kodak-gold-200", o: { vig: 0.25, soft: 0.1 }, desc: "The SLR that brought millions into photography. Clean, classic 35mm." },
    { id: "leica-m6", name: "Leica M6", year: 1984, kind: "rangefinder", c1: "#141414", c2: "#b9b9bd", c3: "#e8e8ea", brand: "Leica", red: true, fmt: "35", aspect: 1.5, frame: "rebate", film: "kodak-trix-400", o: { vig: 0.2 }, desc: "The street photographer's rangefinder. Crisp Summicron rendering, gentle falloff." },
    { id: "lomo-lca", name: "LOMO LC-A", year: 1984, kind: "rangefinder", c1: "#202022", c2: "#3a3a3c", c3: "#8a8a8a", brand: "LOMO", fmt: "35", aspect: 1.5, frame: "rebate", film: "kodak-ultramax-400", o: { vig: 0.75, soft: 0.25, sat: 1.15 }, desc: "Soviet compact that started Lomography. Deep tunnel vignette and punchy colour." },
    { id: "holga", name: "Holga 120N", year: 1982, kind: "box", c1: "#18181a", c2: "#2a2a2c", c3: "#5a5a5a", brand: "HOLGA", fmt: "120", aspect: 1, frame: "film120", film: "kodak-portra-400", o: { vig: 0.9, soft: 0.6, leak: 0.7, dist: 0.04 }, desc: "Plastic lens, plastic body, light leaks by design. Dreamy and unpredictable." },
    { id: "diana", name: "Diana F+", year: 1960, kind: "box", c1: "#9ad1d4", c2: "#f4efe6", c3: "#3c6e71", brand: "DIANA", fmt: "120", aspect: 1, frame: "film120", film: "fuji-pro-400h", o: { vig: 0.7, soft: 0.75, leak: 0.35, dist: 0.03, ca: 0.6 }, desc: "1960s giveaway camera. Super soft, pastel and glowing." },
    { id: "brownie", name: "Kodak Brownie Hawkeye", year: 1949, kind: "brownie", c1: "#121212", c2: "#bfbfbf", c3: "#e6c34a", brand: "Brownie", fmt: "120", aspect: 1, frame: "print", film: "kodak-hie", o: { vig: 0.65, soft: 0.55, dist: 0.05 }, desc: "Post-war family box camera. Curved field, soft corners, timeless." },
    { id: "rollei", name: "Rolleiflex 2.8F", year: 1960, kind: "tlr", c1: "#151515", c2: "#c4c4c7", c3: "#e0e0e0", brand: "Rolleiflex", fmt: "120", aspect: 1, frame: "film120", film: "ilford-hp5", o: { vig: 0.3, soft: 0.1 }, desc: "Twin-lens reflex. Waist-level, square, beautifully sharp Planar." },
    { id: "hasselblad", name: "Hasselblad 500C/M", year: 1970, kind: "slr6", c1: "#141414", c2: "#cfcfd2", c3: "#3d7bd9", brand: "HASSELBLAD", fmt: "120", aspect: 1, frame: "film120", film: "kodak-portra-160", o: { vig: 0.2 }, desc: "The camera that went to the Moon. Square, sharp, modular." },
    { id: "pentax67", name: "Pentax 67", year: 1969, kind: "slr67", c1: "#1a1a1a", c2: "#bdbdc0", c3: "#6b4a2b", brand: "PENTAX", fmt: "120", aspect: 1.24, frame: "film120", film: "kodak-ektar-100", o: { vig: 0.3 }, desc: "The 'big SLR'. Huge 6x7 negatives, shallow depth of field." },
    { id: "xpan", name: "Hasselblad XPan", year: 1998, kind: "pano", c1: "#2a2a2c", c2: "#9c9ca0", c3: "#e0e0e0", brand: "XPan", fmt: "35", aspect: 2.7, frame: "rebate", film: "cinestill-800t", o: { vig: 0.35 }, desc: "Panoramic rangefinder. 24x65mm frames across two 35mm frames." },
    { id: "nimslo", name: "Nimslo 3D", year: 1980, kind: "nimslo", c1: "#151515", c2: "#7d7d80", c3: "#d33", brand: "NIMSLO", fmt: "35", aspect: 0.75, frame: "none", film: "kodak-gold-200", multi: { cols: 4, rows: 1, order: "pingpong", seq: false }, o: { vig: 0.35, soft: 0.2 }, desc: "Four lenses fire at once, each from a slightly different position. Played back as a Live Photo, it sways between the four viewpoints like a 3D wigglegram. The depth is simulated from the picture." },
    { id: "nishika", name: "Nishika N8000", year: 1989, kind: "nimslo", c1: "#1b1b1d", c2: "#c9a227", c3: "#e8e8e8", brand: "NISHIKA", fmt: "35", aspect: 0.75, frame: "none", film: "kodak-ultramax-400", multi: { cols: 4, rows: 1, order: "pingpong", seq: false, depth: 1.3 }, o: { vig: 0.5, soft: 0.35 }, desc: "The cheaper, softer 4-lens 3D camera that followed the Nimslo. Wider lens spacing gives a stronger wobble, with gold trim and plastic optics." },
    { id: "sampler", name: "Lomo ActionSampler", year: 1998, kind: "sampler", c1: "#2b5cd6", c2: "#f2f2f2", c3: "#ffd23f", brand: "ActionSampler", fmt: "35", aspect: 1.5, frame: "print", film: "kodak-ultramax-400", multi: { cols: 2, rows: 2, order: "cycle", seq: true }, o: { vig: 0.4, soft: 0.3 }, desc: "Four lenses fire one after another over a quarter of a second. As a Live Photo it cycles through the four moments; as a print it is the classic 2x2 grid." },
    { id: "oktomat", name: "Lomo Oktomat", year: 1998, kind: "oktomat", c1: "#d8d8d8", c2: "#e2001a", c3: "#222", brand: "OKTOMAT", fmt: "35", aspect: 1.5, frame: "print", film: "kodak-gold-200", multi: { cols: 4, rows: 2, order: "cycle", seq: true }, o: { vig: 0.45, soft: 0.3 }, desc: "Eight lenses fire in sequence over 2.5 seconds. Live Photo mode plays all eight moments in a loop; print mode makes the 4x2 contact strip." },
    { id: "halfframe", name: "Olympus Pen F", year: 1963, kind: "rangefinder", c1: "#1d1d1d", c2: "#d6d6d8", c3: "#f0f0f0", brand: "PEN", fmt: "35", aspect: 1.5, frame: "rebate", film: "kodak-portra-400", special: "diptych", o: { vig: 0.3 }, desc: "Half-frame: two vertical pictures per 35mm frame, printed as a diptych." },
    { id: "polaroid-sx70", name: "Polaroid SX-70", year: 1972, kind: "sx70", c1: "#2a2a2a", c2: "#c8b089", c3: "#8a6d45", brand: "Polaroid", fmt: "instant", aspect: 1, frame: "polaroid", film: "polaroid-600", o: { vig: 0.35, soft: 0.35 }, desc: "The folding instant SLR. Soft, painterly instant colour." },
    { id: "polaroid-600", name: "Polaroid 600 OneStep", year: 1981, kind: "instant", c1: "#1d1d1f", c2: "#2b2b2d", c3: "#e94e3d", brand: "Polaroid", fmt: "instant", aspect: 1, frame: "polaroid", film: "polaroid-600", o: { vig: 0.4, soft: 0.3, flash: 0.6 }, desc: "The rainbow-stripe classic. Built-in flash and an iconic white frame." },
    { id: "instax", name: "Instax Mini 12", year: 2023, kind: "instax", c1: "#f6c1d2", c2: "#fbe2ea", c3: "#d86a8c", brand: "instax", fmt: "instant", aspect: 0.74, frame: "instax", film: "instax-mini", o: { vig: 0.25, flash: 0.5 }, desc: "Credit-card prints, bright and poppy, with flash every time." },
    { id: "disposable", name: "Disposable (QuickSnap)", year: 1987, kind: "disposable", c1: "#1aa15a", c2: "#f4f4f4", c3: "#ffd400", brand: "QuickSnap", fmt: "none", aspect: 1.5, frame: "minilab", film: "disposable-flash", o: { vig: 0.5, soft: 0.35, flash: 0.9 }, date: true, desc: "Single-use plastic. Flash blasts the subject, background falls into darkness." },
    { id: "minox", name: "Minox B (spy camera)", year: 1958, kind: "spy", c1: "#c7c7ca", c2: "#2a2a2a", c3: "#8f8f92", brand: "MINOX", fmt: "spy", aspect: 1.375, frame: "rebate", film: "kodak-technical-pan", o: { vig: 0.6, soft: 0.3 }, desc: "Cold War pocket camera on 8x11mm film. Used for copying documents. Tiny negatives, big grain." },
    { id: "pinhole", name: "Wooden Pinhole", year: 1850, kind: "pinhole", c1: "#a8743f", c2: "#7a4f26", c3: "#2a1a0e", brand: "f/200", fmt: "120", aspect: 1, frame: "print", film: "ilford-fp4", o: { vig: 0.95, soft: 0.9 }, desc: "No lens at all, just a tiny hole. Infinite depth of field and soft everything." },
    { id: "fisheye", name: "Fisheye One", year: 2005, kind: "fisheye", c1: "#e83f6f", c2: "#ffd6e0", c3: "#2b2b2b", brand: "Fisheye", fmt: "35", aspect: 1.5, frame: "minilab", film: "kodak-colorplus-200", special: "circle", o: { vig: 0.2, dist: 0.9 }, desc: "180 degrees through a bulging lens, recorded as a circle on the frame." },
    { id: "super8", name: "Super 8 Camera", year: 1965, kind: "super8", c1: "#2c2c2e", c2: "#b5b5b8", c3: "#e0a33a", brand: "Super 8", fmt: "super8", aspect: 1.33, frame: "super8", film: "super8-kodachrome", o: { vig: 0.55, soft: 0.45 }, desc: "Home-movie cartridges. A small gate, soft optics and warm, dense colour." },
    // ---- digital & odd devices (generic, unbranded). fmt "digital": no film canister, a memory card instead.
    { id: "ccd-digicam", name: "CCD Digicam", year: 2004, kind: "digicam", c1: "#c9cbd1", c2: "#55585f", c3: "#1d6fe0", brand: "5.0 MP", fmt: "digital", aspect: 1.333, frame: "none", digital: { res: 900, noise: .035, sharp: 1.1, sat: 1.4, con: 1.15, wb: [0.95, 1, 1.12], bloom: .5, fringe: 1, clip: .9, jpeg: .2 }, o: { vig: .1 }, date: true, desc: "The mid-2000s pocket camera everyone's chasing again: punchy CCD colour, cyan skies, purple fringing and blooming highlights." },
    { id: "floppy-cam", name: "Floppy-Disk Camera", year: 1998, kind: "mavica", c1: "#2b2b2e", c2: "#8e9096", c3: "#3fa34d", brand: "FLOPPY 0.3MP", fmt: "digital", aspect: 1.333, frame: "none", digital: { res: 420, noise: .05, sat: .9, con: 1.08, wb: [1.1, 1.0, 0.88], jpeg: .55, soft: .45, clip: .88 }, o: { vig: .15 }, desc: "Saved straight to a 1.44 MB floppy. 640x480, soft, warm and gently crunchy JPEG." },
    { id: "flip-phone", name: "Flip Phone VGA", year: 2005, kind: "phone", c1: "#28292d", c2: "#a8abb3", c3: "#ff7a00", brand: "VGA", fmt: "digital", aspect: 1.333, frame: "none", digital: { res: 300, noise: .09, sat: 1.2, con: 1.2, wb: [0.93, 1.08, 0.92], jpeg: .6, soft: .5, clip: .85, sharp: .6 }, o: { vig: .3 }, desc: "A fixed-focus phone camera from the flip-phone era: greenish, smeary, noisy and very 2005." },
    { id: "webcam", name: "Webcam 2007", year: 2007, kind: "webcam", c1: "#f2f2f4", c2: "#1c1c1f", c3: "#30a0ff", brand: "WEBCAM", fmt: "digital", aspect: 1.333, frame: "none", digital: { res: 360, noise: .13, sat: .7, con: 1.45, wb: [0.9, 1.0, 1.18], soft: .3, clip: .78, jpeg: .4 }, o: { vig: .25 }, desc: "Laptop-chat quality: crushed blacks, blown windows and that cold fluorescent glow." },
    { id: "console-cam", name: "Handheld Console Cam", year: 1998, kind: "console", c1: "#c8c4be", c2: "#3a3a8a", c3: "#a83262", brand: "CAMERA", fmt: "digital", aspect: 1.143, frame: "none", digital: { res: 128, palette: "gameboy", con: 1.2 }, o: {}, desc: "The 128x112 pocket-console camera: four shades of pea green, dithered into chunky pixels." },
    { id: "receipt-cam", name: "Receipt Printer Cam", year: 2019, kind: "receipt", c1: "#f4f4f2", c2: "#2a2a2c", c3: "#e94b3c", brand: "THERMAL", fmt: "digital", aspect: 0.72, frame: "none", digital: { res: 384, palette: "receipt", con: 1.3 }, o: {}, overlay: "receipt", desc: "Prints the shot on till-roll thermal paper: 1-bit dither, faded black ink and a timestamped receipt footer." },
    { id: "scanner-cam", name: "Flatbed Scanner", year: 2001, kind: "scanbox", c1: "#dfe1e4", c2: "#3b3f45", c3: "#7fd3ff", brand: "SCAN", fmt: "digital", aspect: 1.414, frame: "none", digital: { res: 1000, scan: 1, sat: 1.1, con: 1.15 }, o: {}, desc: "Press your face (or flowers) onto the glass: razor-thin focus, black void behind and a slit-scan warp from moving mid-scan." },
    { id: "cctv", name: "CCTV Camera", year: 1999, kind: "cctv", c1: "#e8e8e8", c2: "#2b2b2b", c3: "#d82020", brand: "CAM 01", fmt: "digital", aspect: 1.333, frame: "none", digital: { res: 520, mono: [0.9, 1.0, 1.08], noise: .1, con: 1.35, scanlines: .35, dist: .35, clip: .85 }, o: { vig: .35 }, overlay: "cctv", desc: "Security-camera footage: cold monochrome, scanlines, a wide barrel lens and a burnt-in timestamp." },
    { id: "trailcam", name: "Trail Camera (IR)", year: 2012, kind: "trail", c1: "#4b5a3a", c2: "#2a3022", c3: "#c9b36a", brand: "TRAIL", fmt: "digital", aspect: 1.778, frame: "none", digital: { res: 720, ir: 1, noise: .12, con: 1.25, flash: .7, clip: .9 }, o: { vig: .4 }, overlay: "trail", desc: "Motion-triggered night camera: infrared flash, glowing foliage, heavy noise and the info bar along the bottom." },
    { id: "camcorder", name: "Hi8 Camcorder", year: 1994, kind: "camcorder", c1: "#2a2a2c", c2: "#55575c", c3: "#e04040", brand: "Hi8", fmt: "digital", aspect: 1.333, frame: "none", digital: { res: 420, noise: .06, sat: 1.2, con: 1.1, bleed: 1, interlace: 1, wb: [1.04, 1, 0.96], soft: .5 }, o: { vig: .2 }, overlay: "rec", desc: "Family-holiday tape: chroma bleed, interlaced lines, warm colour and the REC indicator." },
    { id: "video-dslr", name: "Video DSLR", year: 2008, kind: "dslr", c1: "#1a1a1c", c2: "#3a3a3e", c3: "#d02020", brand: "HD", fmt: "digital", aspect: 1.778, frame: "none", digital: { res: 1400, sat: 1.05, con: 1.08, wb: [1.0, 1.02, 0.98], clip: .95, sharp: .4 }, o: { vig: .2 }, desc: "The camera that started the indie film boom: clean 1080p, slightly green-leaning colour and hard-clipping highlights." },
    { id: "smart-phone", name: "Computational Phone", year: 2021, kind: "smart", c1: "#2c3e50", c2: "#111", c3: "#9ad0ff", brand: "", fmt: "digital", aspect: 1.333, frame: "none", digital: { res: 1400, hdr: 1.4, sat: 1.3, con: 1.0, sharp: 1.6, wb: [0.98, 1, 1.03] }, o: {}, desc: "Modern phone processing: flattened HDR, lifted shadows, crunchy sharpening and bright, safe colour." },
    { id: "sprocket", name: "Sprocket Rocket", year: 2010, kind: "pano", c1: "#d8d8d8", c2: "#2b2b2b", c3: "#e11", brand: "SPROCKET", fmt: "35", aspect: 2.4, frame: "sprockets", film: "lomochrome-metropolis", o: { vig: 0.6, soft: 0.4 }, desc: "Exposes across the sprocket holes, so the perforations become part of the picture." },
  ];

  // ---------------------------------------------------------------- drawing helpers
  const lens = (x, y, r, c2, opt = {}) => `
    <g id="lens" data-cx="${x}" data-cy="${y}" data-r="${r}">
      <circle cx="${x}" cy="${y}" r="${r}" fill="${c2}"/>
      <circle cx="${x}" cy="${y}" r="${r * 0.88}" fill="#0b0b0c"/>
      ${opt.ring ? `<circle cx="${x}" cy="${y}" r="${r * 0.94}" fill="none" stroke="#000" stroke-width="2" stroke-dasharray="3 4" opacity=".6"/>` : ""}
      <circle cx="${x}" cy="${y}" r="${r * 0.7}" fill="url(#glass)"/>
      <g class="iris"><circle cx="${x}" cy="${y}" r="${r * 0.7}" fill="#000" transform-origin="${x} ${y}" class="irisDisc" style="transform:scale(0)"/></g>
      <ellipse cx="${x - r * 0.25}" cy="${y - r * 0.28}" rx="${r * 0.18}" ry="${r * 0.1}" fill="#fff" opacity=".55" transform="rotate(-35 ${x - r * 0.25} ${y - r * 0.28})"/>
    </g>`;
  const smallLens = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#222"/><circle cx="${x}" cy="${y}" r="${r * 0.72}" fill="url(#glass)"/><circle class="irisDisc" cx="${x}" cy="${y}" r="${r * 0.72}" fill="#000" transform-origin="${x} ${y}" style="transform:scale(0)"/><circle cx="${x - r * 0.25}" cy="${y - r * 0.25}" r="${r * 0.15}" fill="#fff" opacity=".6"/>`;
  const leather = (x, y, w, h, c) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}"/><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#leather)" opacity=".5"/>`;
  const txt = (x, y, s, size, fill, w = 700, anchor = "middle") => `<text x="${x}" y="${y}" font-family="Big Shoulders Display, Arial Narrow, sans-serif" font-weight="${w}" font-size="${size}" fill="${fill}" text-anchor="${anchor}" letter-spacing="1">${s}</text>`;
  const flashBox = (x, y, w, h) => `<rect id="flash" x="${x}" y="${y}" width="${w}" height="${h}" rx="4" fill="#e9eef2" stroke="#999"/><rect x="${x + 4}" y="${y + 4}" width="${w - 8}" height="${h - 8}" rx="2" fill="url(#fresnel)"/>`;
  const lever = (x, y, c) => `<g id="lever" style="transform-box:fill-box;transform-origin:85% 50%"><rect x="${x}" y="${y}" width="46" height="8" rx="4" fill="${c}"/></g>`;

  function drawCamera(cam) {
    const { c1, c2, c3 } = cam;
    let g = "";
    switch (cam.kind) {
      case "slr":
        g = `<path d="M330 172 L352 112 Q355 104 364 104 L436 104 Q445 104 448 112 L470 172Z" fill="${c2}"/>${txt(400, 150, cam.brand, 22, c1)}
          <rect x="226" y="166" width="348" height="34" rx="10" fill="${c2}"/>
          <rect x="260" y="152" width="34" height="18" rx="4" fill="${c1}"/>${lever(500, 158, c1)}<rect x="540" y="150" width="18" height="16" rx="4" fill="${c1}"/>
          <rect x="226" y="192" width="348" height="170" rx="16" fill="${c1}"/>${leather(226, 214, 348, 120, c1)}
          <rect x="226" y="330" width="348" height="32" rx="12" fill="${c2}"/>
          ${lens(400, 282, 92, c2, { ring: 1 })}`; break;
      case "slr6":
        g = `<rect x="262" y="96" width="276" height="96" rx="8" fill="${c1}"/><rect x="276" y="110" width="248" height="70" rx="4" fill="#222"/>
          <rect x="262" y="186" width="276" height="200" rx="10" fill="${c2}"/>${leather(276, 196, 248, 180, c1)}
          ${txt(400, 214, cam.brand, 20, c2)}<rect x="532" y="216" width="40" height="40" rx="20" fill="${c2}"/>${lever(540, 196, c1)}
          ${lens(400, 300, 84, c2, { ring: 1 })}<circle cx="400" cy="300" r="96" fill="none" stroke="${c3}" stroke-width="5" opacity=".9"/>`; break;
      case "slr67":
        g = `<path d="M310 160 L340 88 L460 88 L490 160Z" fill="${c1}"/>${txt(400, 132, cam.brand, 26, c2)}
          <rect x="196" y="156" width="408" height="42" rx="10" fill="${c2}"/>${lever(520, 146, c1)}
          <rect x="196" y="190" width="408" height="190" rx="18" fill="${c1}"/>${leather(196, 210, 408, 150, c1)}
          <rect x="560" y="206" width="70" height="166" rx="18" fill="${c3}"/><path d="M566 220 q20 70 0 140" stroke="#3b2614" stroke-width="3" fill="none" opacity=".5"/>
          ${lens(390, 290, 106, c2, { ring: 1 })}`; break;
      case "rangefinder":
        g = `<rect x="214" y="168" width="372" height="44" rx="14" fill="${c2}"/>
          <rect x="236" y="180" width="56" height="24" rx="3" fill="#2b3640"/><rect x="242" y="184" width="44" height="16" fill="url(#glass)"/>
          <rect x="452" y="180" width="40" height="24" rx="3" fill="#2b3640"/><rect x="508" y="180" width="56" height="24" rx="3" fill="#2b3640"/><rect x="514" y="184" width="44" height="16" fill="url(#glass)"/>
          ${lever(470, 156, c1)}<rect x="300" y="156" width="30" height="14" rx="4" fill="${c1}"/>
          <rect x="214" y="204" width="372" height="156" rx="16" fill="${c1}"/>${leather(214, 214, 372, 130, c1)}
          ${cam.red ? `<circle cx="540" cy="232" r="13" fill="#d40000"/><text x="540" y="236" font-size="8" fill="#fff" text-anchor="middle" font-family="serif" font-style="italic">Leica</text>` : txt(530, 238, cam.brand, 18, c2)}
          ${lens(380, 292, 76, c2, { ring: 1 })}`; break;
      case "pano":
        g = `<rect x="170" y="172" width="460" height="42" rx="14" fill="${c2}"/>
          <rect x="196" y="182" width="52" height="24" rx="3" fill="#2b3640"/><rect x="552" y="182" width="52" height="24" rx="3" fill="#2b3640"/>
          ${lever(520, 160, c1)}<rect x="170" y="206" width="460" height="150" rx="16" fill="${c1}"/>${leather(170, 216, 460, 124, c1)}
          ${txt(250, 250, cam.brand, 22, c2)}${lens(410, 288, 72, c2, { ring: 1 })}
          ${cam.id === "sprocket" ? `<circle cx="560" cy="250" r="14" fill="${c3}"/>` : ""}`; break;
      case "box":
        g = `<rect x="246" y="120" width="308" height="268" rx="34" fill="${c1}"/><rect x="246" y="120" width="308" height="54" rx="26" fill="${c2}"/>
          <rect x="370" y="98" width="60" height="30" rx="6" fill="${c2}"/><rect x="380" y="104" width="40" height="18" fill="url(#glass)"/>
          ${lever(500, 108, c3)}${txt(400, 160, cam.brand, 24, cam.id === "diana" ? c3 : "#ddd")}
          <circle cx="400" cy="280" r="104" fill="${c2}"/><circle cx="400" cy="280" r="100" fill="none" stroke="#000" stroke-opacity=".3" stroke-width="2" stroke-dasharray="2 5"/>
          ${lens(400, 280, 78, c3)}`; break;
      case "brownie":
        g = `<rect x="268" y="108" width="264" height="290" rx="16" fill="${c1}"/>${leather(268, 108, 264, 290, c1)}
          <rect x="330" y="76" width="140" height="40" rx="18" fill="${c2}"/><rect x="355" y="128" width="90" height="34" rx="4" fill="#222"/><rect x="362" y="134" width="76" height="22" fill="url(#glass)"/>
          <rect x="300" y="190" width="200" height="190" rx="14" fill="#222"/><path d="M300 190 h200 v190 h-200z" fill="none" stroke="${c2}" stroke-width="4"/>
          ${txt(400, 222, "Brownie", 22, c3, 800)}${lens(400, 300, 46, c2)}${lever(470, 92, c2)}`; break;
      case "tlr":
        g = `<rect x="292" y="70" width="216" height="64" rx="8" fill="${c2}"/><rect x="292" y="126" width="216" height="290" rx="12" fill="${c1}"/>${leather(292, 140, 216, 266, c1)}
          <rect x="316" y="132" width="168" height="34" rx="4" fill="${c2}"/>${txt(400, 156, cam.brand, 22, c1)}
          ${smallLens(400, 220, 50)}<g>${lens(400, 334, 58, c2, { ring: 1 })}</g><rect x="506" y="250" width="34" height="40" rx="14" fill="${c2}"/><g id="lever"><rect x="510" y="300" width="30" height="10" rx="5" fill="${c2}"/></g>`; break;
      case "instant":
        g = `<path d="M240 150 L560 150 L580 400 L220 400Z" fill="${c1}"/><path d="M240 150 L560 150 L566 196 L234 196Z" fill="${c2}"/>
          ${[0, 1, 2, 3, 4, 5].map(i => `<rect x="${384 + i * 8}" y="200" width="8" height="196" fill="${["#e94e3d", "#f39a2b", "#f6d32d", "#4cb050", "#2b8fd6", "#8648b5"][i]}"/>`).join("")}
          ${flashBox(440, 106, 110, 46)}<rect x="250" y="160" width="60" height="28" rx="4" fill="#2b3640"/>
          ${lens(318, 278, 56, "#333")}${txt(500, 330, "Polaroid", 22, "#eee", 700)}<rect id="slot" x="268" y="392" width="264" height="10" rx="3" fill="#050505"/>`; break;
      case "sx70":
        g = `<path d="M250 132 L550 132 L550 168 L250 168Z" fill="${c2}"/><path d="M258 168 L542 168 L560 392 L240 392Z" fill="${c1}"/>${leather(262, 174, 276, 214, c3)}
          <path d="M330 92 L470 92 L520 132 L280 132Z" fill="${c2}"/>${lens(400, 262, 58, c2, { ring: 1 })}${txt(400, 360, "SX-70", 22, c2)}
          <g id="lever"><rect x="500" y="140" width="40" height="10" rx="5" fill="#b33"/></g><rect id="slot" x="290" y="388" width="220" height="10" rx="3" fill="#050505"/>`; break;
      case "instax":
        g = `<rect x="226" y="118" width="348" height="280" rx="64" fill="${c1}"/><rect x="226" y="118" width="348" height="64" rx="40" fill="${c2}" opacity=".7"/>
          <rect id="slot" x="300" y="118" width="200" height="8" rx="3" fill="#a24"/>${flashBox(250, 150, 84, 46)}<rect x="480" y="150" width="58" height="30" rx="8" fill="#333"/>
          <circle cx="400" cy="290" r="104" fill="${c2}"/>${lens(400, 290, 66, "#eee")}${txt(400, 380, "instax mini 12", 18, c3)}${lever(520, 104, c3)}`; break;
      case "disposable":
        g = `<rect x="236" y="196" width="328" height="170" rx="14" fill="${c2}"/><rect x="236" y="250" width="328" height="70" fill="${c1}"/><rect x="236" y="316" width="328" height="10" fill="${c3}"/>
          ${txt(470, 296, "QuickSnap", 30, "#fff", 800)}${txt(470, 312, "FLASH · 27 EXP", 11, "#fff", 600)}
          ${flashBox(470, 206, 80, 38)}<rect x="252" y="208" width="44" height="26" rx="3" fill="#222"/>
          <circle cx="330" cy="288" r="40" fill="#ddd"/>${smallLens(330, 288, 30)}<g id="lens" data-cx="330" data-cy="288" data-r="30"></g>
          <g id="lever"><rect x="520" y="182" width="36" height="16" rx="3" fill="#333"/><path d="M522 184 h32 M522 188 h32 M522 192 h32" stroke="#666"/></g>`; break;
      case "nimslo":
        g = `<rect x="180" y="178" width="440" height="40" rx="14" fill="${c2}"/><rect x="180" y="210" width="440" height="150" rx="16" fill="${c1}"/>${leather(180, 222, 440, 126, c1)}
          ${txt(400, 204, cam.brand + " 3D", 20, c1)}${lever(540, 166, c1)}
          ${[280, 360, 440, 520].map(x => `<circle cx="${x}" cy="290" r="38" fill="${c2}"/>${smallLens(x, 290, 30)}`).join("")}<g id="lens" data-cx="400" data-cy="290" data-r="38"></g>`; break;
      case "sampler":
        g = `<rect x="262" y="128" width="276" height="270" rx="26" fill="${c1}"/><rect x="262" y="128" width="276" height="46" rx="22" fill="${c2}"/>${txt(400, 160, cam.brand, 20, c1)}
          ${[[352, 240], [448, 240], [352, 330], [448, 330]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="36" fill="${c3}"/>${smallLens(x, y, 26)}`).join("")}<g id="lens" data-cx="400" data-cy="285" data-r="40"></g>${lever(470, 116, c2)}`; break;
      case "oktomat":
        g = `<rect x="200" y="150" width="400" height="230" rx="22" fill="${c1}"/><rect x="200" y="150" width="400" height="40" rx="18" fill="${c2}"/>${txt(400, 178, cam.brand, 20, "#fff", 800)}
          ${[0, 1, 2, 3].flatMap(i => [0, 1].map(j => [262 + i * 92, 240 + j * 80])).map(([x, y]) => `<circle cx="${x}" cy="${y}" r="32" fill="${c3}"/>${smallLens(x, y, 24)}`).join("")}<g id="lens" data-cx="400" data-cy="280" data-r="40"></g>${lever(520, 138, c3)}`; break;
      case "spy":
        g = `<rect x="180" y="236" width="440" height="96" rx="46" fill="${c1}"/><rect x="180" y="236" width="440" height="96" rx="46" fill="url(#metal)"/>
          <rect x="196" y="250" width="160" height="68" rx="30" fill="${c2}"/><rect x="214" y="262" width="34" height="22" rx="3" fill="url(#glass)"/>
          ${smallLens(300, 284, 16)}<g id="lens" data-cx="300" data-cy="284" data-r="16"></g>${txt(500, 296, "MINOX", 26, "#333", 800)}<g id="lever"><rect x="560" y="226" width="30" height="12" rx="4" fill="#333"/></g>`; break;
      case "pinhole":
        g = `<rect x="250" y="130" width="300" height="250" rx="8" fill="${c1}"/>${Array.from({ length: 12 }, (_, i) => `<path d="M250 ${148 + i * 20} q75 ${i % 2 ? 6 : -6} 150 0 t150 0" stroke="${c2}" stroke-width="2" fill="none" opacity=".55"/>`).join("")}
          <rect x="370" y="236" width="60" height="60" rx="4" fill="${c3}"/><circle cx="400" cy="266" r="4" fill="#000"/><circle class="irisDisc" cx="400" cy="266" r="12" fill="#fff" transform-origin="400 266" style="transform:scale(0)"/>
          <g id="lens" data-cx="400" data-cy="266" data-r="12"></g><g id="lever"><rect x="356" y="306" width="88" height="14" rx="3" fill="${c3}"/></g>${txt(400, 360, "f/200", 20, "#3a2410")}`; break;
      case "fisheye":
        g = `<rect x="262" y="166" width="276" height="200" rx="40" fill="${c1}"/><rect x="262" y="166" width="276" height="44" rx="30" fill="${c2}"/>${txt(400, 196, "FISHEYE", 20, c1, 800)}
          <circle cx="400" cy="290" r="82" fill="${c3}"/>${lens(400, 290, 74, c3)}<ellipse cx="380" cy="268" rx="40" ry="22" fill="#fff" opacity=".18"/>${lever(470, 152, c3)}`; break;
      case "digicam":
        g = `<rect x="200" y="150" width="400" height="230" rx="34" fill="${c1}"/><rect x="200" y="150" width="400" height="230" rx="34" fill="url(#metal)"/>
          <rect x="250" y="134" width="60" height="18" rx="6" fill="${c2}"/><rect x="510" y="128" width="40" height="22" rx="8" fill="${c2}"/>
          ${txt(530, 360, cam.brand, 16, c2)}<rect x="470" y="180" width="90" height="34" rx="6" fill="#e9eef2" stroke="#aaa"/><rect id="flash" x="474" y="184" width="82" height="26" rx="4" fill="url(#fresnel)"/>
          ${lens(360, 270, 78, "#9a9ca3", { ring: 1 })}<circle cx="360" cy="270" r="96" fill="none" stroke="${c3}" stroke-width="3" opacity=".7"/><g id="lever"></g>`; break;
      case "mavica":
        g = `<rect x="190" y="150" width="420" height="240" rx="18" fill="${c1}"/><rect x="190" y="370" width="420" height="20" rx="6" fill="#111"/><rect x="230" y="358" width="140" height="10" rx="2" fill="#444"/>
          ${txt(510, 200, cam.brand, 18, c3)}${lens(330, 270, 84, c2, { ring: 1 })}<rect x="480" y="230" width="90" height="60" rx="6" fill="#222"/><g id="lever"></g>`; break;
      case "phone":
        g = `<rect x="300" y="60" width="200" height="190" rx="26" fill="${c1}"/><rect x="300" y="250" width="200" height="200" rx="26" fill="${c2}"/><rect x="320" y="270" width="160" height="80" rx="6" fill="#0f1720"/>
          <rect x="300" y="240" width="200" height="20" rx="8" fill="#111"/>${smallLens(400, 120, 26)}<circle cx="455" cy="110" r="8" fill="${c3}"/>${txt(400, 205, cam.brand, 16, "#ccc")}<g id="lever"></g>
          ${[0, 1, 2].map(r => [0, 1, 2].map(k => `<rect x="${330 + k * 48}" y="${365 + r * 26}" width="38" height="18" rx="6" fill="#333"/>`).join("")).join("")}`; break;
      case "webcam":
        g = `<circle cx="400" cy="230" r="120" fill="${c1}"/><circle cx="400" cy="230" r="120" fill="url(#metal)"/>${lens(400, 230, 70, c2, {})}<circle cx="485" cy="150" r="8" fill="${c3}"/>
          <rect x="370" y="345" width="60" height="40" fill="${c1}"/><rect x="290" y="380" width="220" height="24" rx="12" fill="${c2}"/><g id="lever"></g>`; break;
      case "console":
        g = `<rect x="270" y="70" width="260" height="380" rx="22" fill="${c1}"/><rect x="295" y="95" width="210" height="160" rx="10" fill="#555b5e"/><rect x="330" y="115" width="140" height="120" fill="#8bac0f"/>
          <circle cx="400" cy="60" r="34" fill="#7a2c8f"/>${smallLens(400, 60, 20)}<rect x="300" y="300" width="22" height="66" rx="4" fill="#222"/><rect x="278" y="322" width="66" height="22" rx="4" fill="#222"/>
          <circle cx="470" cy="320" r="16" fill="${c3}"/><circle cx="440" cy="345" r="16" fill="${c3}"/>${txt(400, 290, cam.brand, 16, c2)}<g id="lever"></g>`; break;
      case "receipt":
        g = `<rect x="230" y="170" width="340" height="210" rx="24" fill="${c1}"/><rect x="250" y="150" width="300" height="40" rx="12" fill="${c2}"/><rect x="290" y="120" width="220" height="44" fill="#fffef8"/>
          <g id="slot" y="150"></g>${smallLens(320, 270, 36)}<rect x="420" y="240" width="110" height="60" rx="8" fill="#e5e5e2"/>${txt(475, 278, cam.brand, 16, c3)}<g id="lever"></g>`; break;
      case "scanbox":
        g = `<rect x="150" y="200" width="500" height="180" rx="14" fill="${c1}"/><rect x="170" y="190" width="460" height="30" rx="8" fill="${c2}"/><rect x="190" y="228" width="420" height="120" fill="#20262c"/>
          <rect id="lens" x="200" y="230" width="14" height="116" fill="${c3}" opacity=".9"/>${txt(600, 370, cam.brand, 16, c2)}<g id="lever"></g>`; break;
      case "cctv":
        g = `<rect x="210" y="170" width="330" height="130" rx="20" fill="${c1}"/><rect x="520" y="160" width="60" height="150" rx="10" fill="${c1}"/>${lens(270, 235, 52, c2, {})}
          <rect x="350" y="300" width="40" height="80" fill="${c2}"/><rect x="300" y="380" width="140" height="20" rx="6" fill="${c2}"/><circle cx="500" cy="200" r="7" fill="${c3}"/>${txt(440, 250, cam.brand, 18, c2)}<g id="lever"></g>`; break;
      case "trail":
        g = `<rect x="280" y="80" width="240" height="340" rx="40" fill="${c1}"/><rect x="300" y="110" width="200" height="90" rx="10" fill="#151515"/>${[0, 1, 2, 3, 4, 5].map(k => `<circle cx="${325 + (k % 3) * 75}" cy="${135 + (k / 3 | 0) * 40}" r="13" fill="#5a1010"/>`).join("")}
          ${lens(400, 270, 46, c2, {})}<rect x="350" y="340" width="100" height="40" rx="8" fill="${c2}"/>${txt(400, 368, cam.brand, 16, c3)}<g id="lever"></g>`; break;
      case "camcorder":
        g = `<rect x="240" y="170" width="300" height="160" rx="30" fill="${c1}"/><rect x="520" y="150" width="90" height="70" rx="12" fill="${c2}"/><rect x="250" y="150" width="140" height="30" rx="10" fill="${c2}"/>
          ${lens(240, 250, 62, c2, { ring: 1 })}<circle cx="480" cy="200" r="9" fill="${c3}"/>${txt(430, 300, cam.brand, 20, c3)}<g id="lever"></g>`; break;
      case "dslr":
        g = `<path d="M330 172 L352 112 Q355 104 364 104 L436 104 Q445 104 448 112 L470 172Z" fill="${c2}"/><rect x="216" y="166" width="368" height="200" rx="26" fill="${c1}"/>${leather(226, 214, 348, 120, c1)}
          <rect x="520" y="170" width="70" height="190" rx="22" fill="${c2}"/>${lens(390, 282, 100, "#222", { ring: 1 })}<circle cx="560" cy="200" r="8" fill="${c3}"/>${txt(400, 150, cam.brand, 18, "#ddd")}<g id="lever"></g>`; break;
      case "smart":
        g = `<rect x="300" y="60" width="200" height="390" rx="34" fill="${c1}"/><rect x="320" y="90" width="110" height="110" rx="28" fill="${c2}"/>${smallLens(352, 122, 18)}${smallLens(398, 122, 18)}${smallLens(352, 168, 18)}
          <circle cx="400" cy="170" r="6" fill="#ffd"/><g id="lever"></g>`; break;
      case "super8":
        g = `<rect x="250" y="160" width="340" height="150" rx="20" fill="${c1}"/><path d="M430 300 L470 300 L500 410 L452 410Z" fill="${c2}"/>
          <rect x="560" y="186" width="60" height="44" rx="14" fill="#111"/>${txt(450, 250, "SUPER 8", 24, c3, 800)}
          <rect x="180" y="200" width="90" height="90" rx="10" fill="${c2}"/>${lens(200, 245, 48, "#555", { ring: 1 })}<g id="lever"><rect x="456" y="330" width="16" height="22" rx="4" fill="#d33"/></g>`; break;
    }
    return g;
  }

  // ---------------------------------------------------------------- film canisters
  const BRANDS = [
    [/cinestill/i, "#c8102e", "#111", "#fff"], [/kodak|eastman|kodachrome|ektachrome|ektar|portra|vision3|tri-x|t-max|kodacolor|verita|aerochrome|hie|technical pan|aerocolor/i, "#ffb81c", "#e4002b", "#111"],
    [/fuji|velvia|provia|astia|superia|eterna|natura|instax/i, "#00843d", "#fff", "#fff"], [/ilford|harman|kentmere|delta|hp5|fp4|pan f/i, "#111", "#fff", "#fff"],
    [/lomo/i, "#e6007e", "#ffe600", "#fff"], [/polaroid/i, "#111", "#fff", "#fff"], [/rollei|agfa|aviphot/i, "#e30613", "#fff", "#fff"],
  ];
  function brandColors(name) { for (const [re, a, b, t] of BRANDS) if (re.test(name)) return [a, b, t]; return ["#444", "#ccc", "#fff"]; }
  function canister(fmt, stockName) {
    const [a, b, t] = brandColors(stockName);
    const label = stockName.replace(/\s*\(.*?\)/g, "").split("/")[0].trim().toUpperCase().slice(0, 22);
    if (fmt === "120") return `<g id="can"><rect x="-26" y="-74" width="52" height="10" rx="3" fill="#111"/><rect x="-26" y="64" width="52" height="10" rx="3" fill="#111"/>
      <rect x="-22" y="-66" width="44" height="132" fill="${a}"/><rect x="-22" y="-20" width="44" height="40" fill="${b}"/>
      <text x="0" y="5" transform="rotate(-90)" font-size="10" text-anchor="middle" fill="${t === "#111" ? "#fff" : a === "#111" ? "#111" : "#fff"}" font-family="Big Shoulders Display,sans-serif" font-weight="800">${label}</text>
      <rect x="20" y="-60" width="90" height="120" fill="#1c1c1c" opacity=".9"/><text x="64" y="4" font-size="9" fill="#e8a04a" text-anchor="middle" font-family="monospace">120</text></g>`;
    if (fmt === "instant") return `<g id="can"><rect x="-80" y="-66" width="160" height="132" rx="6" fill="#151515"/><rect x="-66" y="-52" width="132" height="98" rx="2" fill="#222"/>
      <text x="0" y="0" font-size="13" text-anchor="middle" fill="#fff" font-family="Big Shoulders Display,sans-serif" font-weight="800">${label}</text><text x="0" y="18" font-size="10" text-anchor="middle" fill="#aaa" font-family="monospace">8 PHOTOS</text></g>`;
    if (fmt === "super8") return `<g id="can"><rect x="-60" y="-56" width="120" height="112" rx="8" fill="#ffd21f"/><rect x="-60" y="-56" width="120" height="30" fill="#e4002b"/><circle cx="-24" cy="12" r="18" fill="#222"/><circle cx="24" cy="12" r="18" fill="#222"/>
      <text x="0" y="-36" font-size="11" text-anchor="middle" fill="#fff" font-family="Big Shoulders Display,sans-serif" font-weight="800">${label}</text></g>`;
    if (fmt === "spy") return `<g id="can"><rect x="-50" y="-20" width="44" height="40" rx="8" fill="#888"/><rect x="6" y="-20" width="44" height="40" rx="8" fill="#888"/><rect x="-6" y="-8" width="12" height="16" fill="#3a2a12"/>
      <text x="0" y="36" font-size="10" text-anchor="middle" fill="#ddd" font-family="monospace">MINOX 8x11</text></g>`;
    if (fmt === "none") return `<g id="can"></g>`;
    return `<g id="can"><rect x="-34" y="-62" width="68" height="124" rx="8" fill="${a}"/><rect x="-34" y="-62" width="68" height="14" fill="#555"/><rect x="-34" y="48" width="68" height="14" fill="#555"/>
      <rect x="-12" y="-76" width="24" height="16" rx="3" fill="#333"/><rect x="-34" y="-10" width="68" height="30" fill="${b}"/>
      <text x="0" y="10" font-size="11" text-anchor="middle" fill="${t}" font-family="Big Shoulders Display,sans-serif" font-weight="800">${label.slice(0, 13)}</text>
      <path d="M34 -40 h60 q6 0 6 6 v60 h-66z" fill="#c4632a"/>${[0, 1, 2, 3].map(i => `<rect x="${44 + i * 14}" y="-36" width="6" height="7" rx="1" fill="#111"/><rect x="${44 + i * 14}" y="14" width="6" height="7" rx="1" fill="#111"/>`).join("")}</g>`;
  }

  // ---------------------------------------------------------------- sound (synthesized, no files)
  let ac = null, soundOn = true;
  function audio() { if (!soundOn) return null; try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === "suspended") ac.resume(); return ac; } catch { return null; } }
  function noise(dur, gain, freq = 3000, q = 1, t0 = 0) {
    const a = audio(); if (!a) return; const n = a.sampleRate * dur | 0, b = a.createBuffer(1, n, a.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3);
    const s = a.createBufferSource(); s.buffer = b; const f = a.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = freq; f.Q.value = q;
    const g = a.createGain(); g.gain.value = gain; s.connect(f).connect(g).connect(a.destination); s.start(a.currentTime + t0);
  }
  function tone(type, f0, f1, dur, gain, t0 = 0) {
    const a = audio(); if (!a) return; const o = a.createOscillator(), g = a.createGain(); o.type = type;
    o.frequency.setValueAtTime(f0, a.currentTime + t0); o.frequency.exponentialRampToValueAtTime(f1, a.currentTime + t0 + dur);
    g.gain.setValueAtTime(gain, a.currentTime + t0); g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + t0 + dur);
    o.connect(g).connect(a.destination); o.start(a.currentTime + t0); o.stop(a.currentTime + t0 + dur + 0.02);
  }
  const SFX = {
    shutter: () => { noise(0.035, 0.9, 2500, 0.8); noise(0.05, 0.6, 1200, 1, 0.06); },
    wind: () => { for (let i = 0; i < 6; i++) noise(0.012, 0.35, 4200, 3, i * 0.045); },
    clunk: () => { noise(0.08, 0.7, 300, 1.2); tone("sine", 140, 60, 0.12, 0.25); },
    flash: () => tone("sine", 2200, 6400, 0.7, 0.05),
    motor: () => { tone("sawtooth", 90, 110, 0.9, 0.06); noise(0.9, 0.08, 600, 0.6); },
    scan: () => { tone("triangle", 110, 118, 2.3, 0.05); for (let i = 0; i < 10; i++) noise(0.01, 0.12, 5000, 4, 0.2 * i); },
    pour: () => noise(1.2, 0.18, 900, 0.4),
    blip: () => tone("square", 880, 1320, 0.08, 0.04),
  };

  // ---------------------------------------------------------------- animation helpers
  const RM = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const anim = (el, kf, opt) => el ? el.animate(kf, Object.assign({ fill: "forwards", easing: "cubic-bezier(.2,.7,.2,1)" }, opt)).finished.catch(() => {}) : Promise.resolve();
  const defs = `<defs><radialGradient id="glass" cx="40%" cy="35%" r="70%"><stop offset="0" stop-color="#6f8fb8"/><stop offset=".45" stop-color="#1c2a4a"/><stop offset=".8" stop-color="#3a1e4a"/><stop offset="1" stop-color="#060608"/></radialGradient>
    <pattern id="leather" width="6" height="6" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1.2" fill="#000"/><circle cx="5" cy="5" r=".9" fill="#fff" opacity=".12"/></pattern>
    <linearGradient id="fresnel" x1="0" x2="1"><stop offset="0" stop-color="#fff"/><stop offset=".5" stop-color="#cfd8e0"/><stop offset="1" stop-color="#fff"/></linearGradient>
    <linearGradient id="metal" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".5"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".25"/></linearGradient>
    <radialGradient id="cone" cx="50%" cy="0%" r="100%"><stop offset="0" stop-color="#fff6d8" stop-opacity=".85"/><stop offset="1" stop-color="#fff6d8" stop-opacity="0"/></radialGradient></defs>`;

  function cameraSVG(cam, stockName) {
    return `<svg viewBox="0 0 800 480" class="camsvg" role="img" aria-label="${cam.name} with ${stockName}">${defs}
      <ellipse cx="400" cy="430" rx="260" ry="18" fill="#000" opacity=".45"/>
      <g id="camg" style="transform-origin:400px 260px">${drawCamera(cam)}</g>
      ${cam.fmt === "digital" ? `<g id="canWrap" transform="translate(680 250)"><g id="can"><rect x="-30" y="-40" width="60" height="78" rx="6" fill="#1d6fe0"/><path d="M-30 -40 L10 -40 L30 -20 L30 38 L-30 38Z" fill="#2b2b2b"/><rect x="-22" y="-32" width="36" height="20" rx="2" fill="#e8c65a"/><text x="0" y="22" text-anchor="middle" font-size="11" fill="#fff" font-family="JetBrains Mono,monospace">SD</text></g></g>` : `<g id="canWrap" transform="translate(680 250)">${canister(cam.fmt, stockName)}</g>`}
      <text id="counter" x="400" y="462" text-anchor="middle" font-family="JetBrains Mono,monospace" font-size="15" fill="#e8a04a" opacity="0"></text></svg>`;
  }

  // Shoot: load film -> wind -> fire -> reveal. outCanvas is the final picture canvas; overlay is an empty div over the stage.
  async function shoot(overlay, outCanvas, cam, stockName, opts = {}) {
    if (RM()) { overlay.innerHTML = ""; overlay.hidden = true; return; }
    overlay.hidden = false;
    overlay.innerHTML = cameraSVG(cam, stockName) + `<div class="whiteflash"></div><div class="animcap"></div>`;
    const svg = overlay.querySelector("svg"), camg = svg.querySelector("#camg"), canW = svg.querySelector("#canWrap"), can = svg.querySelector("#can");
    const cap = overlay.querySelector(".animcap"), counter = svg.querySelector("#counter"), flashEl = overlay.querySelector(".whiteflash");
    const say = s => cap.textContent = s;
    outCanvas.style.opacity = 0;
    await anim(camg, [{ transform: "translateY(30px) scale(.9)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 450 });
    // 1. load
    if (cam.fmt !== "none") {
      say(cam.fmt === "digital" ? "Inserting memory card" : `Loading ${stockName}`);
      await anim(can, [{ transform: "translateX(240px) rotate(20deg)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 550 });
      await wait(250);
      SFX.clunk();
      await anim(can, [{ transform: "none", opacity: 1 }, { transform: "translateX(-250px) scale(.35)", opacity: 0 }], { duration: 480, easing: "cubic-bezier(.6,0,.8,.4)" });
      await anim(camg, [{ transform: "scale(1)" }, { transform: "scale(1.03) translateY(-4px)" }, { transform: "scale(1)" }], { duration: 260 });
    } else { say("Pre-loaded: 27 exposures"); await wait(500); }
    // 2. wind
    say(cam.fmt === "digital" ? "Powering on" : "Advancing film");
    const lev = svg.querySelector("#lever");
    SFX.wind();
    for (let i = 0; i < 2; i++) await anim(lev, [{ transform: "rotate(0)" }, { transform: "rotate(-28deg)" }, { transform: "rotate(0)" }], { duration: 230 });
    counter.textContent = "▸ 1"; counter.style.opacity = 1;
    // 3. compose
    say(cam.multi ? (cam.multi.seq ? `${cam.multi.cols * cam.multi.rows} lenses, one after another` : "Four lenses, one instant") : "Focusing");
    await anim(camg, [{ transform: "scale(1)" }, { transform: "scale(1.12)" }], { duration: 520, easing: "ease-in-out" });
    // 4. fire
    if (cam.o.flash) { SFX.flash(); await wait(350); }
    SFX.shutter(); if (cam.multi && cam.multi.seq) for (let k = 1; k < cam.multi.cols * cam.multi.rows; k++) setTimeout(SFX.shutter, k * (cam.multi.cols * cam.multi.rows > 4 ? 140 : 110));
    const discs = [...svg.querySelectorAll(".irisDisc")];
    discs.forEach(d => d.animate([{ transform: "scale(0)" }, { transform: "scale(1)" }, { transform: "scale(0)" }], { duration: 160, delay: cam.multi && cam.multi.seq ? discs.indexOf(d) * (cam.multi.cols * cam.multi.rows > 4 ? 140 : 110) : 0 }));
    const fl = svg.querySelector("#flash"); if (fl && cam.o.flash) fl.animate([{ fill: "#fff", filter: "drop-shadow(0 0 30px #fff)" }, { fill: "#e9eef2" }], { duration: 400 });
    flashEl.animate([{ opacity: cam.o.flash ? 0.95 : 0.55 }, { opacity: 0 }], { duration: cam.o.flash ? 520 : 260 });
    overlay.animate([{ transform: "translate(2px,1px)" }, { transform: "translate(-2px,-1px)" }, { transform: "none" }], { duration: 120 });
    say(cam.multi && cam.multi.seq ? "Click-click-click-click" + (cam.multi.cols * cam.multi.rows > 4 ? "-click-click-click-click" : "") : "Click");
    await wait(cam.multi && cam.multi.seq ? (cam.multi.cols * cam.multi.rows > 4 ? 1250 : 520) : 380);
    // 5. reveal
    const instant = cam.fmt === "instant";
    if (instant) {
      SFX.motor(); say("Ejecting… let it develop");
      const slot = svg.querySelector("#slot"), top = slot && +slot.getAttribute("y") < 200;
      await anim(camg, [{ transform: "scale(1.12)" }, { transform: "scale(1)" }], { duration: 300 });
      outCanvas.style.opacity = 1;
      await anim(outCanvas, [{ transform: `translateY(${top ? "-" : ""}0%) scale(.32) translateY(${top ? 40 : -40}%)`, filter: "brightness(.25) saturate(0) sepia(.6) hue-rotate(150deg)", clipPath: top ? "inset(100% 0 0 0)" : "inset(0 0 100% 0)" },
        { transform: `scale(.32) translateY(${top ? -95 : 95}%)`, filter: "brightness(.3) saturate(0) sepia(.6) hue-rotate(150deg)", clipPath: "inset(0 0 0 0)" }], { duration: 900, easing: "linear" });
      svg.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 500, fill: "forwards" });
      await anim(outCanvas, [{ transform: `scale(.32) translateY(${top ? -95 : 95}%)`, filter: "brightness(.3) saturate(0) sepia(.6) hue-rotate(150deg)" },
        { transform: "none", filter: "brightness(.6) saturate(.3) sepia(.3)", offset: 0.35 }, { transform: "none", filter: "none" }], { duration: 2600, easing: "ease-in-out" });
    } else {
      if (cam.fmt === "digital") {
        say(cam.overlay === "receipt" ? "Printing…" : "Saving to card");
        svg.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 400, fill: "forwards" });
        outCanvas.style.opacity = 1;
        await anim(outCanvas, cam.overlay === "receipt" ? [{ clipPath: "inset(0 0 100% 0)" }, { clipPath: "inset(0 0 0 0)" }] : [{ filter: "brightness(3) blur(6px)", transform: "scale(.96)" }, { filter: "none", transform: "none" }], { duration: cam.overlay === "receipt" ? 1600 : 700, easing: cam.overlay === "receipt" ? "steps(24)" : "ease-out" });
        overlay.innerHTML = ""; overlay.hidden = true; return;
      }
      say("Developing the negative");
      svg.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 500, fill: "forwards" });
      outCanvas.style.opacity = 1;
      await anim(outCanvas, [{ transform: "translate(25%,-5%) scale(.25) rotate(-6deg)", filter: "invert(1) sepia(.7) saturate(2) hue-rotate(-15deg) brightness(.8)", opacity: 0 },
        { transform: "none", filter: "invert(1) sepia(.7) saturate(2) hue-rotate(-15deg) brightness(.8)", opacity: 1, offset: 0.4 },
        { transform: "none", filter: "invert(.5) sepia(.3)", offset: 0.65 }, { transform: "none", filter: "none", opacity: 1 }], { duration: 2200, easing: "ease-in-out" });
    }
    outCanvas.getAnimations().forEach(a => a.cancel()); outCanvas.style.opacity = 1;
    overlay.hidden = true; overlay.innerHTML = "";
  }

  // Darkroom: enlarger, trays, image appears in the developer
  async function darkroom(overlay, outCanvas, dev) {
    if (RM()) return;
    const sun = dev.sun;
    overlay.hidden = false;
    overlay.innerHTML = `<div class="dark ${sun ? "sun" : ""}"><svg viewBox="0 0 800 480" class="dsvg">${defs}
        ${sun ? `<circle cx="680" cy="70" r="46" fill="#ffe98a"/><g opacity=".5">${Array.from({ length: 12 }, (_, i) => `<line x1="680" y1="70" x2="${680 + 80 * Math.cos(i * Math.PI / 6)}" y2="${70 + 80 * Math.sin(i * Math.PI / 6)}" stroke="#ffe98a" stroke-width="4"/>`).join("")}</g>`
        : `<rect x="370" y="0" width="60" height="70" fill="#2a1414"/><rect x="330" y="60" width="140" height="70" rx="8" fill="#3a1d1d"/><rect x="385" y="128" width="30" height="26" fill="#241010"/><path id="cone" d="M385 154 L415 154 L520 300 L280 300Z" fill="url(#cone)" opacity="0"/>`}
        <ellipse cx="400" cy="420" rx="300" ry="26" fill="#000" opacity=".5"/>
        <rect x="160" y="300" width="480" height="120" rx="16" fill="${dev.tray || "#d8d8d8"}" opacity=".95"/><rect x="176" y="312" width="448" height="96" rx="10" fill="${dev.liquid || "#7a3a2a"}" opacity=".55"/></svg>
      <div class="paper"><canvas></canvas></div><div class="tongs"></div><div class="animcap"></div><ol class="dsteps">${dev.steps.map(s => `<li>${s}</li>`).join("")}</ol></div>`;
    const wrap = overlay.querySelector(".dark"), paper = overlay.querySelector(".paper"), pc = paper.querySelector("canvas"), cap = overlay.querySelector(".animcap"), steps = [...overlay.querySelectorAll(".dsteps li")];
    pc.width = outCanvas.width; pc.height = outCanvas.height; pc.getContext("2d").drawImage(outCanvas, 0, 0);
    outCanvas.style.opacity = 0;
    const blank = sun ? "sepia(1) saturate(3) hue-rotate(20deg) brightness(1.25) contrast(.2)" : "brightness(2.6) contrast(.15) saturate(0)";
    pc.style.filter = blank;
    const stepOn = i => steps.forEach((s, j) => s.classList.toggle("on", j === i));
    await anim(wrap, [{ opacity: 0 }, { opacity: 1 }], { duration: 400 });
    stepOn(0); cap.textContent = steps[0].textContent;
    if (!sun) { const cone = overlay.querySelector("#cone"); SFX.blip(); await anim(cone, [{ opacity: 0 }, { opacity: 1 }, { opacity: 1 }, { opacity: 0 }], { duration: 1300 }); }
    else { await anim(pc, [{ filter: blank }, { filter: "sepia(.6) hue-rotate(160deg) saturate(1.5) brightness(.75) contrast(.6)" }], { duration: 1500 }); }
    for (let i = 1; i < steps.length; i++) {
      stepOn(i); cap.textContent = steps[i].textContent;
      if (i === 1) { SFX.pour(); paper.animate([{ transform: "rotate(0)" }, { transform: "rotate(1.6deg)" }, { transform: "rotate(-1.6deg)" }, { transform: "rotate(0)" }], { duration: 1100, iterations: 2 });
        await anim(pc, [{ filter: sun ? "sepia(.6) hue-rotate(160deg) saturate(1.5) brightness(.75) contrast(.6)" : blank }, { filter: "brightness(1.3) contrast(.6)", offset: 0.5 }, { filter: "none" }], { duration: 2600, easing: "ease-in" }); }
      else { pc.style.filter = "none"; await wait(700); }
    }
    cap.textContent = "Done. Hang it up to dry.";
    await wait(500);
    await anim(paper, [{ transform: "none" }, { transform: "translateY(-40px) scale(1.25)", opacity: 0 }], { duration: 500 });
    outCanvas.style.opacity = 1; overlay.hidden = true; overlay.innerHTML = "";
  }

  // Scan: a light bar sweeps over the film and the scan builds up behind it
  async function scan(overlay, outCanvas, scannerName) {
    if (RM()) return;
    overlay.hidden = false;
    overlay.innerHTML = `<div class="scanbed"><canvas></canvas><div class="lightbar"></div><div class="animcap">${scannerName}: scanning at 4000 dpi</div></div>`;
    const c = overlay.querySelector("canvas"), bar = overlay.querySelector(".lightbar");
    c.width = outCanvas.width; c.height = outCanvas.height; c.getContext("2d").drawImage(outCanvas, 0, 0);
    outCanvas.style.opacity = 0; SFX.scan();
    const d = 2300;
    c.animate([{ clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 0 0 0)" }], { duration: d, fill: "forwards", easing: "linear" });
    await anim(bar, [{ left: "0%" }, { left: "100%" }], { duration: d, easing: "linear" });
    await wait(250); outCanvas.style.opacity = 1; overlay.hidden = true; overlay.innerHTML = "";
  }

  return { CAMERAS, drawCamera, cameraSVG, shoot, darkroom, scan, SFX, setSound: v => soundOn = v, defs };
})();
