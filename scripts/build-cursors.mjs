// Builds assets/cursor/frames/cursors.json from the game's own cursor (assets/cursor/game, downloaded by
// scripts/fetch-game-cursors.mjs): every cursor the page can show, frame by frame, each frame with its own hotspot
// (the game's origin: the pixel that sits on the mouse position) and its delay in the game.
// The page (js/cursor.js) sizes and paces them; this file keeps the game's values.
// Run: node scripts/build-cursors.mjs   (no packages)
import { readFile, writeFile, mkdir, rm, copyFile } from "node:fs/promises";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const GAME = join(ROOT, "assets", "cursor", "game");
const OUT = join(ROOT, "assets", "cursor", "frames");

// The game's cursor states (UI/Basic.img/Cursor), by meaning.
const STATES = {
  point: 0, clickable: 1, dice: 2, house: 3, pickup: 5, present: 6, scroll_v: 7, scroll_h: 8,
  arrows_v: 9, arrows_h: 10, hold: 11, press: 12, magnifier: 14, magnifier_click: 15, magnifier_look: 16,
  // The spinning gold meso coin dropped in the game, as the busy cursor.
  busy: "meso",
};
// The coin is a dropped item, not a cursor: its game origin is where it lands, and it has no delay of its own.
// As a cursor it spins around its centre, one frame per 120 ms (the game's item animation step).
const COIN_MS = 120;

const game = JSON.parse(await readFile(join(GAME, "game.json"), "utf8"));
await rm(OUT, { recursive: true, force: true });
await mkdir(OUT, { recursive: true });
const manifest = {};
for (const [name, id] of Object.entries(STATES)) {
  const st = game[id];
  if (!st) { console.log(`missing game state ${id} (${name}); run node scripts/fetch-game-cursors.mjs`); continue; }
  manifest[name] = { frames: [] };
  for (const f of st.frames) {
    await copyFile(join(GAME, f.file), join(OUT, f.file));
    const coin = name === "busy";
    manifest[name].frames.push({
      src: f.file, w: f.w, h: f.h,
      ox: coin ? Math.round(f.w / 2) : f.ox, oy: coin ? Math.round(f.h / 2) : f.oy,
      ms: coin ? COIN_MS : f.ms,
    });
  }
  console.log(`${name} (game ${id}): ${st.frames.length} frame(s)`);
}
await writeFile(join(OUT, "cursors.json"), JSON.stringify(manifest, null, 1) + "\n");
console.log(`Wrote ${Object.keys(manifest).length} cursors to assets/cursor/frames`);
