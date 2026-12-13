import { makeSend, servable, localOrigin, readBody as readBodyShared, writeRefusal } from "../../../shared/node/http.mjs";
// Local server for MSClassic Pot Checker.
// Serves the app and keeps data in data/: imported snapshots (history.json), raw CSV copies (imports/),
// and your hide/unhide choices (prefs.json). No dependencies: Node's built-in modules only.
//
// Served by the MSClassic hub only: http://localhost:8770/potions/
import { createServer } from "node:http";
import { shield } from "../../../shared/node/guard.mjs";
import { readFile, writeFile, mkdir, stat } from "node:fs/promises";
import { join, extname, normalize, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = resolve(fileURLToPath(new URL(".", import.meta.url)));
const SHARED = resolve(ROOT, "..", "..", "..", "shared");
import { createBuildToken } from "../../../shared/node/build-token.mjs";
const buildToken = createBuildToken([ROOT, SHARED]);
const DATA = resolve(ROOT, "..", "hub", "data", "potion-market");
const IMPORTS = join(DATA, "imports");
const DB_FILE = join(DATA, "history.json");
const PREFS_FILE = join(DATA, "prefs.json");
const PORT = Number(process.env.PORT) || 8770;

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".csv": "text/csv; charset=utf-8",
  ".ico": "image/x-icon",
};

const ids = (arr) => (Array.isArray(arr) ? arr.filter((x) => typeof x === "string").slice(0, 1000) : []);

async function readJson(file, fallback) {
  try {
    return JSON.parse(await readFile(file, "utf8"));
  } catch {
    return fallback;
  }
}

async function readDb() {
  const db = await readJson(DB_FILE, { snapshots: [] });
  return { snapshots: Array.isArray(db.snapshots) ? db.snapshots : [] };
}

async function writeDb(db) {
  await mkdir(DATA, { recursive: true });
  await writeFile(DB_FILE, JSON.stringify(db, null, 2) + "\n", "utf8");
}

async function readPrefs() {
  const p = await readJson(PREFS_FILE, {});
  return { hidden: ids(p.hidden), unhidden: ids(p.unhidden) };
}

const sendTo = makeSend({ allowOrigin: localOrigin });
const send = (res, status, body, type) => sendTo({ headers: {} }, res, status, body, type);
const readBody = (req, limit = 5 * 1024 * 1024) => readBodyShared(req, limit);

async function handleApi(req, res, url) {
  if (req.method === "GET" && url.pathname === "/api/history") {
    return send(res, 200, await readDb());
  }
  if (req.method === "POST" && url.pathname === "/api/import") {
    const body = JSON.parse(await readBody(req));
    const snap = body.snapshot;
    if (!snap || !Array.isArray(snap.items) || !snap.taken_at) return send(res, 400, { error: "Bad snapshot" });
    const db = await readDb();
    db.snapshots = db.snapshots.filter((s) => s.taken_at !== snap.taken_at);
    db.snapshots.push(snap);
    db.snapshots.sort((a, b) => a.taken_at.localeCompare(b.taken_at));
    db.snapshots = db.snapshots.slice(-1000);
    await writeDb(db);
    if (typeof body.csv === "string" && body.csv.length) {
      await mkdir(IMPORTS, { recursive: true });
      const stamp = snap.taken_at.replace(/[:.]/g, "-");
      const site = snap.source === "cozy.markets" ? "cozy-markets" : "meso-watch";
      await writeFile(join(IMPORTS, `${site}-${stamp}.csv`), body.csv, "utf8");
    }
    return send(res, 200, { ok: true, count: db.snapshots.length });
  }
  if (req.method === "POST" && url.pathname === "/api/clear") {
    await writeDb({ snapshots: [] });
    return send(res, 200, { ok: true });
  }
  if (req.method === "GET" && url.pathname === "/api/prefs") {
    return send(res, 200, await readPrefs());
  }
  if (req.method === "POST" && url.pathname === "/api/prefs") {
    const body = JSON.parse(await readBody(req));
    const prefs = { hidden: ids(body.hidden), unhidden: ids(body.unhidden) };
    await mkdir(DATA, { recursive: true });
    await writeFile(PREFS_FILE, JSON.stringify(prefs, null, 2) + "\n", "utf8");
    return send(res, 200, { ok: true });
  }
  return send(res, 404, { error: "Not found" });
}

async function handleStatic(req, res, url) {
  let p = decodeURIComponent(url.pathname);
  if (p.endsWith("/")) p += "index.html";
  const file = normalize(join(ROOT, p));
  if (file !== ROOT && !file.startsWith(ROOT + sep)) return send(res, 403, "Forbidden", "text/plain");
  if (!servable(p)) return send(res, 404, "Not found", "text/plain");
  try {
    const s = await stat(file);
    if (!s.isFile()) return send(res, 404, "Not found", "text/plain");
    const buf = await readFile(file);
    return send(res, 200, buf, TYPES[extname(file).toLowerCase()] || "application/octet-stream");
  } catch {
    return send(res, 404, "Not found", "text/plain");
  }
}

// mounted by the hub under /potions/ (one server for every MSClassic app); `node server.mjs` alone still works for testing
export const handler = async (req, res) => {
  if (shield(req, res)) return;   // privacy headers, robots.txt, no scrapers, human-pace limit for anyone but this PC
  const refused = writeRefusal(req);
  if (refused) return send(res, 403, { error: refused });
  try {
    const url = new URL(req.url, `http://localhost:${PORT}`);
    if (url.pathname === "/__build") return send(res, 200, { token: await buildToken() });
    if (url.pathname === "/__pid") return send(res, 200, { pid: process.pid, name: "potions" });
    if (url.pathname.startsWith("/api/")) return await handleApi(req, res, url);
    if (url.pathname.startsWith("/data/")) { const f = normalize(join(DATA, decodeURIComponent(url.pathname.slice(6)))); if (!f.startsWith(DATA + sep)) return send(res, 403, "Forbidden", "text/plain"); return send(res, 200, await readFile(f), TYPES[extname(f).toLowerCase()] || "application/octet-stream"); }
    if (url.pathname.startsWith("/shared/")) { const rel = decodeURIComponent(url.pathname.slice(8)); const f = normalize(join(SHARED, rel)); if (!f.startsWith(SHARED + sep)) return send(res, 403, "Forbidden", "text/plain"); return send(res, 200, await readFile(f), TYPES[extname(f).toLowerCase()] || "application/octet-stream"); }
    return await handleStatic(req, res, url);
  } catch (err) {
    req.suite?.log.error(`potions ${req.method} ${req.url} failed`, { err }); if (!req.suite) console.error(err);
    send(res, 500, { error: err.message });
  }
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log("Potion Market runs inside the MSClassic hub: start apps/hub/Start MSClassic Hub.cmd, then open http://localhost:8770/potions/");
  process.exit(1);
}
