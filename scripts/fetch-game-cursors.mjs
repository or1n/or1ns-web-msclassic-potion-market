// Downloads MapleStory's own mouse cursor (game data UI/Basic.img/Cursor, served by maplestory.io) into
// assets/cursor/game/: one PNG per frame plus game.json with each frame's origin (the hotspot: the pixel the game
// puts on the mouse position) and delay in ms. The page anchors every frame by its own origin, so the pointing
// finger stays exactly on the mouse while the rest of the picture animates.
//
// Run: node scripts/fetch-game-cursors.mjs [states]     e.g. node scripts/fetch-game-cursors.mjs 0-20
// Default: the states the page uses (see js/cursor.js). Re-run only to refresh them.
import { mkdir, writeFile, readFile } from "node:fs/promises";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "assets", "cursor", "game");
const VERSION = "GMS/270";
const BASE = `https://maplestory.io/api/wz/${VERSION}/UI/Basic.img/Cursor`;
// 0 normal, 1 clickable (mouse button flashes), 2 dice, 3 house, 5 pick up (hand closes), 6 present,
// 7/9 vertical arrows (animated/still), 8/10 horizontal arrows, 11 holding (fist), 12 pressed, 14-16 magnifier.
const DEFAULT_STATES = "0-16";

const arg = process.argv[2] || DEFAULT_STATES;
const states = arg.split(",").flatMap((part) => {
  const [a, b] = part.split("-").map(Number);
  return b === undefined ? [a] : Array.from({ length: b - a + 1 }, (_, i) => a + i);
});

const started = Date.now();
const stamp = () => `[${new Date().toLocaleTimeString()}]`;
async function getJson(url) {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(20000), headers: { "User-Agent": "pot-checker-cursor-fetch" } });
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`${res.status}`);
      return await res.json();
    } catch (err) {
      if (attempt >= 3) throw new Error(`${url}: ${err.message}`);
      await new Promise((r) => setTimeout(r, 800 * attempt));
    }
  }
}

await mkdir(OUT, { recursive: true });
let manifest = {};
try { manifest = JSON.parse(await readFile(join(OUT, "game.json"), "utf8")); } catch { /* first run */ }

// Besides the cursor states: the spinning gold meso coin dropped in the game (Item/Special/0900.img/09000001),
// used as the busy cursor, since the game's cursor set has none.
const EXTRA = { meso: `https://maplestory.io/api/wz/${VERSION}/Item/Special/0900.img/09000001/iconRaw` };
const jobs = [...states.map((s) => ({ key: String(s), url: `${BASE}/${s}` })), ...Object.entries(EXTRA).map(([key, url]) => ({ key, url }))];

for (const [i, { key: s, url }] of jobs.entries()) {
  const node = await getJson(url);
  const pct = Math.round(((i + 1) / jobs.length) * 100);
  if (!node) { console.log(`${stamp()} ${pct}% state ${s}: not in the game data`); continue; }
  const frameIds = (node.children || []).filter((c) => /^\d+$/.test(c)).sort((a, b) => a - b);
  const frames = [];
  for (const f of frameIds) {
    const [img, origin, delay] = await Promise.all([
      getJson(`${url}/${f}`),
      getJson(`${url}/${f}/origin`),
      getJson(`${url}/${f}/delay`),
    ]);
    if (!img?.value) continue;
    const file = `${s}_${f}.png`;
    const png = Buffer.from(img.value, "base64");
    await writeFile(join(OUT, file), png);
    // Width and height from the PNG header (IHDR).
    frames.push({ file, w: png.readUInt32BE(16), h: png.readUInt32BE(20), ox: origin?.value?.x ?? 0, oy: origin?.value?.y ?? 0, ms: delay?.value ?? 0 });
  }
  manifest[s] = { frames };
  console.log(`${stamp()} ${pct}% state ${s}: ${frames.length} frame(s) ${frames.map((f) => `${f.w}x${f.h}@${f.ox},${f.oy}/${f.ms}ms`).join(" ")}`);
}
await writeFile(join(OUT, "game.json"), JSON.stringify({ source: BASE, ...manifest }, null, 2) + "\n");
console.log(`${stamp()} done in ${((Date.now() - started) / 1000).toFixed(1)} s -> assets/cursor/game`);
