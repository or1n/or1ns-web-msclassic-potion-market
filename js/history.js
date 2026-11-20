// Imported snapshots. Primary store: data/history.json on the local server (/api/history).
// Fallback when the page is opened without the server: this browser's localStorage.
const KEY = "msclassic.snapshots.v1";
const MAX = 500;
let cache = [];
let mode = "memory"; // "server" | "local" | "memory"

function readLocal() {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}
function writeLocal(list) {
  try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* storage blocked */ }
}

/** Loads saved snapshots once at startup. Call and await before rendering. */
export async function initHistory() {
  try {
    const res = await fetch("/api/history", { cache: "no-store" });
    if (res.ok) {
      const db = await res.json();
      cache = Array.isArray(db.snapshots) ? db.snapshots : [];
      mode = "server";
      return { mode, count: cache.length };
    }
  } catch { /* no server: static hosting */ }
  cache = readLocal();
  mode = "local";
  return { mode, count: cache.length };
}

export function storageMode() { return mode; }

export function listSnapshots() {
  return [...cache].sort((a, b) => a.taken_at.localeCompare(b.taken_at));
}

/** Saves a snapshot (and the raw CSV text when the server is running). */
export async function addSnapshot(snapshot, csvText = "") {
  cache = cache.filter((s) => s.taken_at !== snapshot.taken_at);
  cache.push(snapshot);
  cache = cache.slice(-MAX);
  if (mode === "server") {
    const res = await fetch("/api/import", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ snapshot, csv: csvText }),
    });
    if (!res.ok) throw new Error(`Server did not save the import (${res.status})`);
  } else {
    writeLocal(cache);
  }
  return cache.length;
}

export function latestSnapshot() {
  const list = listSnapshots();
  return list.length ? list[list.length - 1] : null;
}

/** Price history for one item name across all snapshots: [{ taken_at, typical }] */
export function priceHistory(name) {
  return listSnapshots()
    .map((s) => {
      const it = s.items.find((i) => i.name === name);
      return it && it.typical != null ? { taken_at: s.taken_at, typical: it.typical } : null;
    })
    .filter(Boolean);
}

export async function clearHistory() {
  cache = [];
  if (mode === "server") {
    await fetch("/api/clear", { method: "POST" });
  } else {
    writeLocal([]);
  }
}

export function exportJson() {
  return JSON.stringify({ snapshots: listSnapshots() }, null, 2);
}
