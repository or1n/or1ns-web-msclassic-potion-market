// Builds assets/cursor/frames/cursors.json: every cursor the page can show, frame by frame, each frame with its own
// hotspot (the pixel that sits on the mouse position) and delay.
// - The game's own cursor (assets/cursor/game, from scripts/fetch-game-cursors.mjs), drawn at 2x like the game on a
//   modern screen; its origins are the game's own, so the fingertip never moves between frames.
// - zaytri's cursors (.cur and animated .ani in assets/cursor/zaytri/{static,animated}) for what the game has no
//   cursor for (busy meso coin, locked). They hold game-size art in a 48 px canvas (Windows doubles them at pointer size 2), so they are drawn at 2x too. Browsers cannot play .ani, so their frames
//   become PNGs here.
// Run: node scripts/build-cursors.mjs   (no packages; only Node's zlib)
import { readFile, writeFile, mkdir, readdir, rm, copyFile } from "node:fs/promises";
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
const SCALE_GAME = 2;
await rm(OUT, { recursive: true, force: true });
await mkdir(OUT, { recursive: true });
const manifest = {};

// The game's cursor states, by their meaning.
const GAME = join(ROOT, "assets", "cursor", "game");
const game = JSON.parse(await readFile(join(GAME, "game.json"), "utf8"));
const GAME_STATES = {
  point: 0, clickable: 1, dice: 2, house: 3, pickup: 5, present: 6, scroll_v: 7, scroll_h: 8,
  arrows_v: 9, arrows_h: 10, hold: 11, press: 12, magnifier: 14, magnifier_click: 15, magnifier_look: 16,
};
for (const [name, id] of Object.entries(GAME_STATES)) {
  const st = game[id];
  if (!st) continue;
  manifest[name] = { scale: SCALE_GAME, frames: [] };
  for (const f of st.frames) {
    const out = `game_${f.file}`;
    await copyFile(join(GAME, f.file), join(OUT, out));
    manifest[name].frames.push({ src: out, w: f.w, h: f.h, ox: f.ox, oy: f.oy, ms: f.ms });
  }
  console.log(`game ${id} -> ${name}: ${st.frames.length} frame(s)`);
}

// zaytri: animated wins over static of the same name; key "zaytri_<name>".
for (const sub of ["static", "animated"]) {
  const dir = join(SRC, sub);
  for (const file of (await readdir(dir)).sort()) {
    const ext = extname(file).toLowerCase();
    const name = `zaytri_${basename(file, ext)}`;
    const buf = await readFile(join(dir, file));
    if (ext === ".cur") {
      const c = readCur(buf);
      const out = `${name}.png`;
      await writeFile(join(OUT, out), c.png);
      manifest[name] = { scale: 2, frames: [{ src: out, w: c.w, h: c.h, ox: c.hotX, oy: c.hotY, ms: 0 }] };
    } else if (ext === ".ani") {
      const a = readAni(buf);
      const files = [];
      for (const [i, f] of a.frames.entries()) {
        const out = `${name}_${String(i).padStart(2, "0")}.png`;
        await writeFile(join(OUT, out), f.png);
        files.push({ out, f });
      }
      manifest[name] = { scale: 2, frames: a.steps.map((st) => { const { out, f } = files[st.frame]; return { src: out, w: f.w, h: f.h, ox: f.hotX, oy: f.hotY, ms: st.ms }; }) };
    } else continue;
    console.log(`zaytri ${sub}/${file}: ${manifest[name].frames.length} frame(s)`);
  }
}
await writeFile(join(OUT, "cursors.json"), JSON.stringify(manifest, null, 1) + "\n");
console.log(`Wrote ${Object.keys(manifest).length} cursors to assets/cursor/frames`);
