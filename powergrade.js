// Film Stock Lab: DaVinci Resolve PowerGrade (.drx) writer, .cube writer and ZIP packer. Runs in the browser.
//
// The .drx layout (GyStill XML whose <Body> is 0x81 + zstd(protobuf node graph)) and every parameter id and
// scale used here follow the reverse-engineered, live-calibrated reference in davinci-resolve-mcp
// ("resolve-advanced/vendor/drx-codec" + "drx-parameters", MIT License, (c) 2025-2026 DaVinci Resolve MCP
// Contributors and Bradford Operations LLC). This file is an independent re-implementation of the small subset
// Film Stock Lab needs: primaries, blur, power windows, key output, node LUT references and ResolveFX nodes.
const FSLPowerGrade = (() => {
  // ------------------------------------------------------------------ bytes / protobuf
  const enc = new TextEncoder();
  const cat = arrs => { let n = 0; for (const a of arrs) n += a.length; const o = new Uint8Array(n); let p = 0; for (const a of arrs) { o.set(a, p); p += a.length; } return o; };
  const varint = v => { let n = Math.trunc(Number(v)); if (!Number.isSafeInteger(n) || n < 0) throw new Error("bad varint " + v); const b = []; while (n > 0x7f) { b.push((n % 128) | 0x80); n = Math.floor(n / 128); } b.push(n); return Uint8Array.from(b); };
  const pVar = (f, v) => cat([varint((f << 3) | 0), varint(v)]);
  const pF32 = (f, v) => { if (!Number.isFinite(v)) throw new Error("non-finite value"); const b = new Uint8Array(4); new DataView(b.buffer).setFloat32(0, v, true); return cat([varint((f << 3) | 5), b]); };
  const pF64 = (f, v) => { const b = new Uint8Array(8); new DataView(b.buffer).setFloat64(0, v, true); return cat([varint((f << 3) | 1), b]); };
  const pBytes = (f, d) => cat([varint((f << 3) | 2), varint(d.length), d]);
  const str = s => enc.encode(s);
  const hex = b => Array.from(b, x => x.toString(16).padStart(2, "0")).join("");

  // zstd frame made of raw (stored) blocks: valid per RFC 8878, readable by any zstd decoder.
  function zstdRaw(src) {
    const head = new Uint8Array(9), dv = new DataView(head.buffer);
    dv.setUint32(0, 0xFD2FB528, true); head[4] = 0xA0; dv.setUint32(5, src.length, true);
    const parts = [head], MAX = 131072; let off = 0;
    do { const len = Math.min(MAX, src.length - off), last = off + len >= src.length ? 1 : 0, h = (len << 3) | last;
      parts.push(Uint8Array.from([h & 255, (h >> 8) & 255, (h >> 16) & 255]), src.subarray(off, off + len)); off += len; } while (off < src.length);
    return cat(parts);
  }
  const body = raw => cat([Uint8Array.of(0x81), zstdRaw(raw)]);

  // ------------------------------------------------------------------ ids (from the calibrated reference)
  const ID = {
    LIFT: [100663320, 100663321, 100663322, 100663323], GAIN: [100663325, 100663326, 100663327, 100663328], GAMMA: [100663330, 100663331, 100663332, 100663333],
    OFFSET: [100663421, 100663422, 100663423], SAT: 100663301, TEMP: 2248147221, TINT: 2248147222, CONTRAST: 2248147137, PIVOT: 2248147136, MIDDETAIL: 2248147219, BOOST: 2248147218,
    COMPANION: 2284847105,
    WIN: { ROTATE: 139460609, ASPECT: 139460612, SOFT_REF: 139460613, SIZE: 139460614, PAN: 139460619, TILT: 139460620, OPACITY: 139460626, TYPE: 2286944264, REF_WIDTH: 2286944269, UNK_0E: 2286944270, UNK_0F: 2286944271, TRACK: 2286944272,
      SOFT: [141557769, 141557770, 141557771, 141557772] },
    BLUR: { RADIUS: [2248147026, 2248147027, 2248147028], HV: [2248147030, 2248147031, 2248147032] },
    KEY: { OUT_GAIN: 204472349, OUT_OFFSET: 204472350 },
    LUT: { SLOT: 2248147104, PATH: 2248147105 },
  };
  const CT = { PRIMARY: 1, QUALIFIER: 2, WIN_SOFT: 3, WINDOW: 4, KEY: 9, WINDOW_R21: 0x10004 };

  const param = (id, v) => pBytes(3, cat([pVar(1, id), pBytes(2, pF32(1, v))]));
  const vparam = (id, v) => pBytes(3, cat([pVar(1, id), pBytes(2, pVar(2, v))]));
  const block = (type, entries) => entries.length ? pBytes(1, cat([pVar(1, type), pVar(3, 1), pBytes(6, pBytes(2, cat([pVar(1, 1), ...entries])))])) : new Uint8Array(0);

  // ------------------------------------------------------------------ node
  // p: { lift/gain/gamma:{r,g,b,master}, offset:{r,g,b}, saturation (UI 0..100, 50 neutral), temperature, tint, contrast, pivot,
  //      midtoneDetail, colorBoost, blur:{radius (UI .5 neutral), hvRatio}, window:{type:'circle'|'linear', size,aspect,pan,tilt,rotate,soft (UI)},
  //      key:{outputGain, outputOffset}, lut:'relative/path.cube', ofx:{pluginId, params} }
  function node(id, index, x, y, label, p, opts) {
    p = p || {}; const blocks = [], presence = []; let hasPrimary = false;
    const prim = [];
    const wheel = (k, ids, neutral, scale = 1) => { const w = p[k]; if (!w) return; ["r", "g", "b", "master"].forEach((c, i) => { if (ids[i] !== undefined && w[c] != null && w[c] !== neutral) prim.push(param(ids[i], w[c] * scale)); }); };
    wheel("lift", ID.LIFT, 0, 2); wheel("gain", ID.GAIN, 1); wheel("gamma", ID.GAMMA, 0, 4);
    if (p.offset) ["r", "g", "b"].forEach((c, i) => { if (p.offset[c]) prim.push(param(ID.OFFSET[i], p.offset[c] / 25)); });
    if (p.saturation !== undefined && p.saturation !== 50) prim.push(param(ID.SAT, p.saturation / 50));
    if (p.temperature) prim.push(param(ID.TEMP, p.temperature));
    if (p.tint) prim.push(param(ID.TINT, p.tint));
    if (p.midtoneDetail) prim.push(param(ID.MIDDETAIL, p.midtoneDetail));
    if (p.contrast !== undefined && p.contrast !== 1) prim.push(param(ID.CONTRAST, p.contrast));
    if (p.pivot !== undefined && p.pivot !== 0.435) prim.push(param(ID.PIVOT, p.pivot));
    if (p.colorBoost) prim.push(param(ID.BOOST, p.colorBoost));
    if (prim.length) {
      blocks.push(block(CT.PRIMARY, prim)); hasPrimary = true;
      blocks.push(block(CT.QUALIFIER, [pBytes(3, cat([pVar(1, ID.COMPANION), pBytes(2, pVar(2, 0))]))]));
      presence.push(3, 4, 5, 6, 18);
    }
    if (p.window) {
      const w = p.window, r21 = Number(opts.resolveVersion) >= 21, t = [], soft = [];
      const lin = w.type === "linear";
      if (!r21) t.push(vparam(ID.WIN.TYPE, 2));
      if (w.rotate) t.push(param(ID.WIN.ROTATE, -w.rotate / 180));
      if (w.size !== undefined && w.size !== 50) t.push(param(ID.WIN.SIZE, 1 + (w.size - 50) * 0.08));
      if (w.aspect !== undefined && w.aspect !== 50) t.push(param(ID.WIN.ASPECT, (50 - w.aspect) / 50));
      if (w.pan !== undefined && w.pan !== 50) t.push(param(ID.WIN.PAN, (w.pan - 50) / 50 * 4096));
      if (w.tilt !== undefined && w.tilt !== 50) t.push(param(ID.WIN.TILT, (w.tilt - 50) / 50 * 4096));
      if (lin) (w.softs || [w.soft || 0, w.soft || 0, w.soft || 0, w.soft || 0]).forEach((s, i) => { if (s) soft.push(param(ID.WIN.SOFT[i], s * 16)); });
      else if (w.soft) t.push(param(ID.WIN.SOFT_REF, w.soft * 16));
      if (r21) {
        const by = new Map(), order = [[ID.WIN.ROTATE, 0], [ID.WIN.ASPECT, 0], [ID.WIN.SOFT_REF, 0], [ID.WIN.SIZE, 1], [ID.WIN.PAN, 0], [ID.WIN.TILT, 0]];
        const vals = { [ID.WIN.ROTATE]: w.rotate ? -w.rotate / 180 : 0, [ID.WIN.ASPECT]: w.aspect !== undefined ? (50 - w.aspect) / 50 : 0, [ID.WIN.SOFT_REF]: !lin && w.soft ? w.soft * 16 : 0,
          [ID.WIN.SIZE]: w.size !== undefined ? 1 + (w.size - 50) * 0.08 : 1, [ID.WIN.PAN]: w.pan !== undefined ? (w.pan - 50) / 50 * 4096 : 0, [ID.WIN.TILT]: w.tilt !== undefined ? (w.tilt - 50) / 50 * 4096 : 0 };
        const out = order.map(([pid]) => param(pid, vals[pid]));
        out.push(vparam(ID.WIN.TYPE, 2), param(ID.WIN.REF_WIDTH, 288), param(ID.WIN.UNK_0E, 0), param(ID.WIN.UNK_0F, 0),
          pBytes(3, cat([pVar(1, ID.WIN.TRACK), pBytes(2, pBytes(10, cat([1, 0, 0, 0, 1, 0, 0, 0, 1].map((v, i) => pF32(i + 1, v)))))])));
        blocks.push(block(CT.WINDOW_R21, out)); if (presence.length) presence.push(CT.WINDOW_R21);
      } else blocks.push(block(CT.WINDOW, t));
      if (soft.length) blocks.push(block(CT.WIN_SOFT, soft));
    }
    if (p.key) { const k = []; if (p.key.outputGain !== undefined && p.key.outputGain !== 1) k.push(param(ID.KEY.OUT_GAIN, p.key.outputGain)); if (p.key.outputOffset) k.push(param(ID.KEY.OUT_OFFSET, p.key.outputOffset)); if (k.length) blocks.push(block(CT.KEY, k)); }
    if (p.blur) { const b = []; if (p.blur.radius !== undefined && p.blur.radius !== 0.5) ID.BLUR.RADIUS.forEach(i => b.push(param(i, (p.blur.radius - 0.5) * 2))); if (p.blur.hvRatio !== undefined && p.blur.hvRatio !== 0.5) ID.BLUR.HV.forEach(i => b.push(param(i, (p.blur.hvRatio - 0.5) * 2))); if (b.length) blocks.push(block(CT.PRIMARY, b)); }
    if (p.lut) {
      if (hasPrimary) throw new Error("A LUT node must not also carry primary corrections");
      const lp = (pid, env) => pBytes(3, cat([Uint8Array.of(0x08), varint(pid), pBytes(2, env)]));
      const list = cat([Uint8Array.of(0x08, 0x01), lp(ID.LUT.SLOT, cat([Uint8Array.of(0x10), varint(6)])), lp(ID.LUT.PATH, pBytes(5, str(p.lut)))]);
      blocks.unshift(pBytes(1, cat([Uint8Array.of(0x08, 0x01, 0x18, 0x01), pBytes(6, pBytes(2, list))])));
      if (!presence.length) presence.push(3, 4, 5, 6, 18);
    }
    const parts = [pVar(1, id), pVar(2, index), pVar(4, x), pVar(5, y)];
    if (label) parts.push(pBytes(6, str(label)));
    parts.push(pVar(7, 1), pVar(8, 44));
    const f9 = blocks.filter(b => b.length);
    if (presence.length) f9.push(pBytes(2, cat(presence.map(varint))));
    if (f9.length) parts.push(pBytes(9, cat(f9)));
    if (p.ofx && p.ofx.pluginId) parts.push(ofxTool(p.ofx.pluginId, p.ofx.params || {}, `OfxImageEffectContextFilter_${opts.clipVersionId}_${id}`));
    else parts.push(pBytes(10, pBytes(1, cat([pVar(1, 0xC0000001), pBytes(2, pVar(2, 2))]))));
    parts.push(pVar(12, opts.ts));
    return pBytes(7, cat(parts));
  }
  function ofxTool(pluginId, params, instanceKey) {
    const all = Object.assign({ resolvefxVersion: "3.2" }, params), entries = [];
    for (const name of Object.keys(all).sort()) {
      const v = all[name]; let vb;
      if (typeof v === "string") vb = pBytes(5, str(v)); else if (typeof v === "boolean") vb = pVar(3, v ? 1 : 0); else vb = pF64(2, v);
      entries.push(pBytes(5, cat([pBytes(1, str(name)), pBytes(2, vb)])));
    }
    const container = pBytes(21, cat([pVar(1, 0x4F4659), pBytes(2, str(pluginId)), pBytes(3, str("OfxImageEffectContextFilter")), pVar(4, 1), ...entries]));
    const e = (id, inner) => pBytes(1, cat([pVar(1, id), pBytes(2, inner)]));
    return pBytes(10, cat([pBytes(1, cat([pVar(1, 0xC0000001), pBytes(2, pVar(2, 2))])), e(0xC0000049, pBytes(5, str(pluginId))), e(0xC000005E, pBytes(5, str(instanceKey))),
      e(0xC0000063, pVar(4, 0)), e(0xC0000087, container), e(0xC00000D2, pVar(4, 0))]));
  }
  const resolution = (w, h) => pBytes(3, cat([pVar(1, w), pVar(2, h), pF32(3, 1), pVar(4, w), pVar(5, h), pF32(6, 1), pVar(7, w), pVar(8, h), pVar(9, 0xFFFFFFFF)]));
  const uuid = () => crypto.randomUUID ? crypto.randomUUID() : "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === "x" ? r : (r & 3 | 8)).toString(16); });
  const esc = s => String(s).replace(/[<>&'"]/g, c => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" }[c]));

  // nodes: [{label, params}] in serial order. Returns the .drx XML string.
  function makeDRX(nodes, meta = {}) {
    const W = meta.width || 1920, H = meta.height || 1080, ts = Math.floor(Date.now() / 1000), clipVersionId = uuid();
    const first = 2, last = 1 + nodes.length, opts = { ts, clipVersionId, resolveVersion: meta.resolveVersion || 21 };
    const parts = [pVar(1, last), pVar(2, 1), resolution(W, H)];
    nodes.forEach((n, i) => parts.push(node(first + i, i + 1, 190 + (i % 6) * 270, 180 + Math.floor(i / 6) * 220, n.label, n.params, opts)));
    for (let i = 0; i < nodes.length - 1; i++) parts.push(pBytes(8, cat([pVar(1, first + i), pVar(3, first + i + 1), pVar(5, 64), pVar(6, 64), pVar(7, 3 + i)])));
    parts.push(pBytes(9, cat([pVar(1, first + 6), pVar(2, 80), pBytes(3, cat([pVar(1, first + 22), pVar(2, 64), pVar(3, first + 6), pVar(4, first)]))])));
    parts.push(pBytes(10, cat([pVar(1, last + 7), pVar(2, 64), pBytes(3, cat([pVar(1, last + 23), pVar(2, 64), pVar(3, last + 7), pVar(4, last)]))])));
    parts.push(pVar(11, 1), pVar(12, ts));
    const marker = pBytes(10, pBytes(1, cat([pVar(1, 0xC0000001), pBytes(2, pVar(2, 2))])));
    const root = cat([pBytes(1, cat(parts)), pBytes(3, cat([pVar(4, 190), pVar(5, 180), pVar(7, 1), pVar(8, 84), pBytes(9, new Uint8Array(0)), marker, pVar(12, ts)]))]);
    const track = cat([pBytes(1, cat([pVar(1, 0xFFFFFFFF), pVar(2, 1), resolution(W, H), pVar(4, 310722), pBytes(9, cat([pVar(1, 2), pVar(2, 64)])), pBytes(10, cat([pVar(1, 3), pVar(2, 64)])), pVar(11, 1), pVar(12, ts)])),
      pBytes(3, cat([pVar(4, 190), pVar(5, 180), pVar(7, 1), pVar(8, 85), pBytes(9, new Uint8Array(0)), marker, pVar(12, ts + 100)]))]);
    const now = new Date().toISOString().replace("Z", "");
    return `<?xml version="1.0" encoding="UTF-8"?>
<!--DbAppVer="19.1.3.0007" DbPrjVer="14"-->
<Gallery::GyStill DbId="${uuid()}">
 <FieldsBlob/>
 <SrcHint>Film Stock Lab</SrcHint>
 <SrcType>1</SrcType>
 <GalleryPath/>
 <Label>${esc(meta.label || "Film Stock Lab PowerGrade")}</Label>
 <RecTC>01:00:00:00</RecTC>
 <SrcTC>00:00:00:00</SrcTC>
 <DpxDescriptor>50</DpxDescriptor>
 <Width>${W}</Width>
 <Height>${H}</Height>
 <BitDepth>10</BitDepth>
 <PAR>1</PAR>
 <Endianship>1</Endianship>
 <CreateTime>${now}</CreateTime>
 <pClipFullVer>
  <ListMgt::LmVersion DbId="${clipVersionId}">
   <FieldsBlob/>
   <Name/>
   <HasCorrection>true</HasCorrection>
   <VerType>0</VerType>
   <ImplVersion>1</ImplVersion>
   <IncludedInRecording>true</IncludedInRecording>
   <FlatPassEnabled>false</FlatPassEnabled>
   <RGBAOutputEnabled>false</RGBAOutputEnabled>
   <Body>${hex(body(root))}</Body>
   <UseVersionClipProcParams>true</UseVersionClipProcParams>
  </ListMgt::LmVersion>
 </pClipFullVer>
 <pTrackVer>
  <ListMgt::LmVersion DbId="${uuid()}">
   <FieldsBlob/>
   <Name/>
   <HasCorrection>false</HasCorrection>
   <VerType>1</VerType>
   <ImplVersion>1</ImplVersion>
   <IncludedInRecording>true</IncludedInRecording>
   <FlatPassEnabled>false</FlatPassEnabled>
   <RGBAOutputEnabled>false</RGBAOutputEnabled>
   <Body>${hex(body(track))}</Body>
   <UseVersionClipProcParams>true</UseVersionClipProcParams>
  </ListMgt::LmVersion>
 </pTrackVer>
 <PrimaryCCMode>0</PrimaryCCMode>
</Gallery::GyStill>
`;
  }

  // ------------------------------------------------------------------ .cube
  function cube(title, lut, N) {
    const L = [`TITLE "${title.replace(/"/g, "")}"`, "# Made with Film Stock Lab", `LUT_3D_SIZE ${N}`, "DOMAIN_MIN 0.0 0.0 0.0", "DOMAIN_MAX 1.0 1.0 1.0"];
    for (let i = 0; i < lut.length; i += 3) L.push(`${lut[i].toFixed(4)} ${lut[i + 1].toFixed(4)} ${lut[i + 2].toFixed(4)}`);
    return L.join("\n") + "\n";
  }

  // ------------------------------------------------------------------ ZIP (stored, no compression)
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = d => { let c = 0xFFFFFFFF; for (let i = 0; i < d.length; i++) c = CRC[(c ^ d[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  function zip(files) { // files: [{name, data: string|Uint8Array}]
    const local = [], central = []; let off = 0;
    const d = new Date(), dosT = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), dosD = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    for (const f of files) {
      const name = str(f.name), data = typeof f.data === "string" ? str(f.data) : f.data, crc = crc32(data);
      const h = new Uint8Array(30), v = new DataView(h.buffer);
      v.setUint32(0, 0x04034b50, true); v.setUint16(4, 20, true); v.setUint16(6, 0x0800, true); v.setUint16(8, 0, true); v.setUint16(10, dosT, true); v.setUint16(12, dosD, true);
      v.setUint32(14, crc, true); v.setUint32(18, data.length, true); v.setUint32(22, data.length, true); v.setUint16(26, name.length, true);
      local.push(h, name, data);
      const c = new Uint8Array(46), w = new DataView(c.buffer);
      w.setUint32(0, 0x02014b50, true); w.setUint16(4, 20, true); w.setUint16(6, 20, true); w.setUint16(8, 0x0800, true); w.setUint16(12, dosT, true); w.setUint16(14, dosD, true);
      w.setUint32(16, crc, true); w.setUint32(20, data.length, true); w.setUint32(24, data.length, true); w.setUint16(28, name.length, true); w.setUint32(42, off, true);
      central.push(c, name); off += 30 + name.length + data.length;
    }
    const cd = cat(central), e = new Uint8Array(22), ev = new DataView(e.buffer);
    ev.setUint32(0, 0x06054b50, true); ev.setUint16(8, files.length, true); ev.setUint16(10, files.length, true); ev.setUint32(12, cd.length, true); ev.setUint32(16, off, true);
    return cat([...local, cd, e]);
  }
  return { makeDRX, cube, zip, crc32, _internals: { node, pVar, pBytes, param, zstdRaw } };
})();
if (typeof module !== "undefined") module.exports = FSLPowerGrade;
