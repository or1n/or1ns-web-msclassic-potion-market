// Turns the MapleStory cursor files (.cur and animated .ani, by zaytri) into PNG frames the browser can draw,
// plus assets/cursor/frames/cursors.json with each cursor's hotspot, size and frame timing.
// Browsers cannot play .ani cursors, so the page draws the frames itself (js/cursor.js).
// Run: node scripts/build-cursors.mjs   (no packages; only Node's zlib)
import { readFile, writeFile, mkdir, readdir } from "node:fs/promises";
import { deflateSync } from "node:zlib";
import { join, dirname, basename, extname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SRC = join(ROOT, "assets", "cursor", "zaytri");
const OUT = join(ROOT, "assets", "cursor", "frames");

// ---- PNG encoder -----------------------------------------------------------------------------
const CRC = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (buf) => { let c = 0xffffffff; for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(w, h, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}

// ---- .cur / .ico -----------------------------------------------------------------------------
/** The largest image of a .cur/.ico file: { w, h, hotX, hotY, png }. */
function readCur(buf) {
  const count = buf.readUInt16LE(4);
  let best = null;
  for (let i = 0; i < count; i++) {
    const e = 6 + i * 16;
    const ent = { w: buf[e] || 256, h: buf[e + 1] || 256, hotX: buf.readUInt16LE(e + 4), hotY: buf.readUInt16LE(e + 6), size: buf.readUInt32LE(e + 8), off: buf.readUInt32LE(e + 12) };
    if (!best || ent.w > best.w) best = ent;
  }
  const img = buf.subarray(best.off, best.off + best.size);
  if (img.readUInt32BE(0) === 0x89504e47) return { ...best, png: Buffer.from(img) };
  return { ...best, png: dibToPng(img, best.w, best.h) };
}

/** A DIB (BITMAPINFOHEADER, colour image then 1-bit AND mask, bottom-up) to PNG. */
function dibToPng(dib, w, h) {
  const hdr = dib.readUInt32LE(0);
  const bpp = dib.readUInt16LE(14);
  const clrUsed = dib.readUInt32LE(32);
  const palN = bpp <= 8 ? (clrUsed || 1 << bpp) : 0;
  const pal = dib.subarray(hdr, hdr + palN * 4);
  const xorOff = hdr + palN * 4;
  const xorStride = Math.ceil((w * bpp) / 32) * 4;
  const andOff = xorOff + xorStride * h;
  const andStride = Math.ceil(w / 32) * 4;
  const out = Buffer.alloc(w * h * 4);
  let anyAlpha = false;
  if (bpp === 32) for (let i = 0; i < w * h; i++) if (dib[xorOff + i * 4 + 3]) { anyAlpha = true; break; }
  for (let y = 0; y < h; y++) {
    const row = h - 1 - y;
    for (let x = 0; x < w; x++) {
      let r, g, b, a = 255;
      if (bpp === 32) {
        const p = xorOff + row * xorStride + x * 4;
        b = dib[p]; g = dib[p + 1]; r = dib[p + 2]; a = anyAlpha ? dib[p + 3] : 255;
      } else if (bpp === 24) {
        const p = xorOff + row * xorStride + x * 3;
        b = dib[p]; g = dib[p + 1]; r = dib[p + 2];
      } else {
        const bit = x * bpp;
        const byte = dib[xorOff + row * xorStride + (bit >> 3)];
        const idx = (byte >> (8 - bpp - (bit & 7))) & ((1 << bpp) - 1);
        b = pal[idx * 4]; g = pal[idx * 4 + 1]; r = pal[idx * 4 + 2];
      }
      if (!anyAlpha || bpp !== 32) {
        const m = dib[andOff + row * andStride + (x >> 3)];
        if (m !== undefined && (m >> (7 - (x & 7))) & 1) a = 0;
      }
      const o = (y * w + x) * 4;
      out[o] = r; out[o + 1] = g; out[o + 2] = b; out[o + 3] = a;
    }
  }
  return png(w, h, out);
}

// ---- .ani (RIFF ACON) ------------------------------------------------------------------------
function readAni(buf) {
  let rate = null, seq = null, jif = 6;
  const frames = [];
  const walk = (start, end) => {
    let p = start;
    while (p + 8 <= end) {
      const id = buf.toString("ascii", p, p + 4);
      const size = buf.readUInt32LE(p + 4);
      const body = p + 8;
      if (id === "LIST") walk(body + 4, body + size);
      else if (id === "anih") jif = buf.readUInt32LE(body + 28) || 6;
      else if (id === "rate") rate = Array.from({ length: size / 4 }, (_, i) => buf.readUInt32LE(body + i * 4));
      else if (id === "seq ") seq = Array.from({ length: size / 4 }, (_, i) => buf.readUInt32LE(body + i * 4));
      else if (id === "icon") frames.push(readCur(buf.subarray(body, body + size)));
      p = body + size + (size & 1);
    }
  };
  walk(12, buf.length);
  const order = seq || frames.map((_, i) => i);
  // Jiffies are 1/60 s.
  const steps = order.map((f, i) => ({ frame: f, ms: Math.round(((rate ? rate[i] : jif) * 1000) / 60) }));
  return { frames, steps };
}

// ---- build -----------------------------------------------------------------------------------
await mkdir(OUT, { recursive: true });
const manifest = {};
for (const file of (await readdir(SRC)).sort()) {
  const ext = extname(file).toLowerCase();
  if (ext !== ".cur" && ext !== ".ani") continue;
  const name = basename(file, ext);
  const buf = await readFile(join(SRC, file));
  if (ext === ".cur") {
    const c = readCur(buf);
    await writeFile(join(OUT, `${name}.png`), c.png);
    manifest[name] = { w: c.w, h: c.h, hotX: c.hotX, hotY: c.hotY, frames: [`${name}.png`], steps: [{ frame: 0, ms: 0 }] };
  } else {
    const a = readAni(buf);
    const names = [];
    for (const [i, f] of a.frames.entries()) {
      const n = `${name}_${String(i).padStart(2, "0")}.png`;
      await writeFile(join(OUT, n), f.png);
      names.push(n);
    }
    const f0 = a.frames[0];
    manifest[name] = { w: f0.w, h: f0.h, hotX: f0.hotX, hotY: f0.hotY, frames: names, steps: a.steps };
  }
  console.log(`${file}: ${manifest[name].frames.length} frame(s), ${manifest[name].w}x${manifest[name].h}, hotspot ${manifest[name].hotX},${manifest[name].hotY}`);
}
await writeFile(join(OUT, "cursors.json"), JSON.stringify(manifest, null, 2) + "\n");
console.log(`Wrote ${Object.keys(manifest).length} cursors to assets/cursor/frames`);
