// Your hide/unhide choices. Saved to data/prefs.json through the local server; falls back to this browser's localStorage.
const KEY = "msclassic.prefs.v1";
let prefs = { hidden: [], unhidden: [] };
let mode = "local";

function readLocal() {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) || "{}");
    return { hidden: Array.isArray(p.hidden) ? p.hidden : [], unhidden: Array.isArray(p.unhidden) ? p.unhidden : [] };
  } catch {
    return { hidden: [], unhidden: [] };
  }
}

export async function initPrefs() {
  try {
    const res = await fetch("/api/prefs", { cache: "no-store" });
    if (res.ok) {
      prefs = await res.json();
      mode = "server";
      return mode;
    }
  } catch { /* static hosting: no server */ }
  prefs = readLocal();
  mode = "local";
  return mode;
}

export function prefsMode() { return mode; }

async function save() {
  if (mode === "server") {
    await fetch("/api/prefs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(prefs),
    });
  } else {
    try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch { /* storage blocked */ }
  }
}

/** Is this item hidden? Default comes from the reference data (hidden:true), then your choices override it. */
export function isHidden(item) {
  if (prefs.unhidden.includes(item.id)) return false;
  if (prefs.hidden.includes(item.id)) return true;
  return !!item.hidden;
}

export async function hideItem(id) {
  prefs.unhidden = prefs.unhidden.filter((x) => x !== id);
  if (!prefs.hidden.includes(id)) prefs.hidden.push(id);
  await save();
}

export async function unhideItem(id) {
  prefs.hidden = prefs.hidden.filter((x) => x !== id);
  if (!prefs.unhidden.includes(id)) prefs.unhidden.push(id);
  await save();
}
