import { loadItems } from "./data.js";
import { mergeAll, enrich, buildSnapshot, BASELINE, GOOD_BELOW } from "./model.js";
import { addSnapshot, latestSnapshot, priceHistory, exportJson, clearHistory, listSnapshots, initHistory, storageMode } from "./history.js";
import { initPrefs, isHidden, hideItem, unhideItem, prefsMode } from "./prefs.js";
import { rangeControl } from "./filters.js";
import { renderBest, renderRanking, renderItemsTable, renderHistoryOptions, ageText } from "./ui.js";
import { renderLineChart } from "./chart.js";

const $ = (id) => document.getElementById(id);
const state = {
  reference: [],
  rank: "HP",
  view: "ranking",
  tableFilter: "all",
  selectedId: null,
  historyItem: null,
  filters: { minSales: 5000, hpMin: 0, hpMax: 2500, mpMin: 0, mpMax: 2500, ratioMin: 0, ratioMax: 4 },
};
const controls = {};

// ---- theme -------------------------------------------------------------
function applyTheme(t) {
  document.documentElement.dataset.theme = t;
  $("theme-icon").textContent = t === "dark" ? "☾" : "☀";
  try { localStorage.setItem("msclassic.theme", t); } catch { /* storage blocked */ }
}
applyTheme((() => { try { return localStorage.getItem("msclassic.theme") || "dark"; } catch { return "dark"; } })());
$("theme-btn").addEventListener("click", () => applyTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark"));

// ---- views (icon tabs, centred in the frame) ----------------------------
function setView(v, rank) {
  state.view = v;
  if (rank) state.rank = rank;
  document.querySelectorAll(".view").forEach((el) => el.classList.toggle("is-active", el.id === `view-${v}`));
  document.querySelectorAll(".tab").forEach((b) => {
    const on = b.dataset.view === v && (!b.dataset.rank || b.dataset.rank === state.rank);
    b.classList.toggle("is-active", on);
    b.setAttribute("aria-selected", String(on));
  });
  refresh();
}
document.querySelectorAll(".tab").forEach((b) => b.addEventListener("click", () => setView(b.dataset.view, b.dataset.rank)));

// ---- filters -----------------------------------------------------------
function buildFilters() {
  const f = state.filters;
  const host = $("filters");
  const mk = (key, opts) => rangeControl(host, { ...opts, value: f[key], onChange: (v) => { f[key] = v; refresh(); } });
  controls.sales = mk("minSales", { id: "f-sales", label: "Min. sales", min: 0, max: 20000, step: 500, unit: "sales" });
  controls.hpMin = mk("hpMin", { id: "f-hpmin", label: "HP per pot (min)", min: 0, max: 2500, step: 10, unit: "HP" });
  controls.hpMax = mk("hpMax", { id: "f-hpmax", label: "HP per pot (max)", min: 0, max: 2500, step: 10, unit: "HP" });
  controls.mpMin = mk("mpMin", { id: "f-mpmin", label: "MP per pot (min)", min: 0, max: 2500, step: 10, unit: "MP" });
  controls.mpMax = mk("mpMax", { id: "f-mpmax", label: "MP per pot (max)", min: 0, max: 2500, step: 10, unit: "MP" });
  controls.ratioMin = mk("ratioMin", { id: "f-ratmin", label: "Ratio vs baseline (min)", min: 0, max: 4, step: 0.05, unit: "×" });
  controls.ratioMax = mk("ratioMax", { id: "f-ratmax", label: "Ratio vs baseline (max)", min: 0, max: 4, step: 0.05, unit: "×" });
}

/** Does a row pass the current filters? Rows with no CSV data pass the sales filter. */
function passes(r) {
  const f = state.filters;
  // Event items (Halloween candies) skip the sales floor so they stay visible.
  if (r.market && !r.event && (r.market.sales ?? 0) < f.minSales) return false;
  if (r.type === "HP" && (r.value < f.hpMin || r.value > f.hpMax)) return false;
  if (r.type === "MP" && (r.value < f.mpMin || r.value > f.mpMax)) return false;
  if (r.mktRatio != null && (r.mktRatio < f.ratioMin || r.mktRatio > f.ratioMax)) return false;
  return true;
}

// ---- data --------------------------------------------------------------
function allRows() {
  return mergeAll(state.reference, latestSnapshot()).map((r) => ({ ...enrich(r), hiddenNow: isHidden(r) }));
}

function refresh() {
  const snap = latestSnapshot();
  const rows = allRows();
  const visible = rows.filter((r) => !r.hiddenNow);
  const hidden = rows.filter((r) => r.hiddenNow);

  const oldest = state.reference.map((r) => r.last_verified).filter(Boolean).sort()[0];
  $("verified-text").textContent = oldest ? `Reference data verified ${ageText(oldest)} (oldest item)` : "";
  $("lastimport-text").textContent = snap
    ? `Last import ${new Date(snap.taken_at).toLocaleString()} · ${snap.items.length} CSV items matched`
    : "No CSV imported yet. Import a meso.watch CSV export.";
  $("save-mode").textContent = storageMode() === "server" && prefsMode() === "server"
    ? "Saved to data/ in this project"
    : "Saved in this browser only (run node server.mjs to save to the project)";

  // Ranking
  const ranked = visible
    .filter((r) => r.market && r.mktPerPt != null && (r.type === "HP" || r.type === "MP") && passes(r))
    .map((r) => ({ ...r, lowVolume: (r.market?.sales ?? 0) < 5000 }));
  renderBest($("best-cards"), ranked, state.rank);
  renderRanking($("ranking"), ranked.filter((r) => r.type === state.rank).sort((a, b) => a.mktPerPt - b.mktPerPt), state.rank, state.selectedId);
  document.querySelectorAll(".seg-btn[data-rank]").forEach((b) => {
    const on = b.dataset.rank === state.rank;
    b.classList.toggle("is-active", on);
    b.setAttribute("aria-selected", String(on));
  });

  // All items (filtered by HP/MP/Both and the range filters)
  renderItemsTable($("items-table"), visible.filter(passes), { filter: state.tableFilter, action: "hide" });
  document.querySelectorAll(".tf-btn").forEach((b) => {
    const on = b.dataset.filter === state.tableFilter;
    b.classList.toggle("is-active", on);
    b.setAttribute("aria-pressed", String(on));
  });
  $("items-count").textContent = `${visible.filter(passes).filter((r) => state.tableFilter === "all" || r.type === state.tableFilter).length} shown · ${hidden.length} hidden`;

  // Hidden
  renderItemsTable($("hidden-table"), hidden, { filter: "all", action: "unhide" });

  // History
  const names = [...new Set(listSnapshots().flatMap((s) => s.items.map((i) => i.name)))].sort();
  if (!state.historyItem || !names.includes(state.historyItem)) state.historyItem = names[0] ?? null;
  renderHistoryOptions($("history-item"), names, state.historyItem);
  renderLineChart($("chart"), state.historyItem ? priceHistory(state.historyItem) : [], { label: "meso" });

  $("baseline-note").textContent = `Baseline: HP ${BASELINE.HP} meso per HP (Meat from NPC), MP ${BASELINE.MP} meso per MP. Good: HP ≤ ${GOOD_BELOW.HP}, MP ≤ ${GOOD_BELOW.MP}.`;
}

async function init() {
  await initHistory();
  await initPrefs();
  buildFilters();
  try {
    const data = await loadItems();
    state.reference = data.items.map((i) => ({ ...i, source: i.source_url }));
    renderSourcesFrom(data.meta);
  } catch (err) {
    $("lastimport-text").textContent = err.message;
  }
  refresh();
}

function renderSourcesFrom(meta) {
  const el = $("sources");
  if (!el || !meta?.sources) return;
  el.innerHTML = meta.sources
    .map((s) => `<li><a href="${s.url}" target="_blank" rel="noopener">${s.name}</a> · ${s.used_for}</li>`)
    .join("");
}

// ---- events ------------------------------------------------------------
$("csv").addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const text = await file.text();
    const snap = buildSnapshot(text, state.reference, new Date());
    if (!snap.items.length) throw new Error("No reference items were found in this CSV.");
    await addSnapshot(snap, text);
    $("status").textContent = `Imported ${snap.items.length} items.`;
  } catch (err) {
    $("status").textContent = err.message;
  }
  e.target.value = "";
  refresh();
});


document.querySelectorAll(".tf-btn").forEach((b) => b.addEventListener("click", () => {
  state.tableFilter = b.dataset.filter;
  refresh();
}));

$("ranking").addEventListener("click", (e) => {
  const row = e.target.closest(".rank-row");
  if (!row) return;
  state.selectedId = row.dataset.id;
  refresh();
});

// Hide / unhide buttons (event delegation on both tables)
document.addEventListener("click", async (e) => {
  const hideBtn = e.target.closest("[data-hide]");
  const unhideBtn = e.target.closest("[data-unhide]");
  if (hideBtn) { await hideItem(hideBtn.dataset.hide); refresh(); }
  if (unhideBtn) { await unhideItem(unhideBtn.dataset.unhide); refresh(); }
});

$("history-item").addEventListener("change", (e) => { state.historyItem = e.target.value; refresh(); });

$("export").addEventListener("click", () => {
  const blob = new Blob([exportJson()], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "msclassic-price-history.json";
  a.click();
  URL.revokeObjectURL(a.href);
});

$("clear").addEventListener("click", async () => {
  if (!confirm("Delete all saved price snapshots?")) return;
  await clearHistory();
  refresh();
});

init();

// Re-read the reference data every 60 s so "verified" ages and any edits to data/items.json stay current.
const REFRESH_MS = 60000;
setInterval(async () => {
  try {
    const data = await loadItems();
    state.reference = data.items.map((i) => ({ ...i, source: i.source_url }));
    refresh();
  } catch { /* keep showing the last good data */ }
}, REFRESH_MS);
