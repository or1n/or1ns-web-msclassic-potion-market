// MSClassic Planner Export, for cozy.markets. A panel on any cozy.markets page lets you keep a catalogue of
// item IDs (with favourites), and scan the selected ones over the last 24 hours. Scanning uses the same
// listings API the page uses, one page at a time, 100 ms apart, capped at MAX_PAGES per item. You press
// the button; nothing runs in the background. Shop names and usernames are NOT exported.
// Outliers are kept (high prices are real for equips); only prices under 10% of the median are dropped later,
// in the planner.
(() => {
  const MAX_PAGES = 200;
  const DELAY_MS = 100;
  const WINDOW_SECONDS = 86400; // 24 hours only: the market moves fast, so the planner uses current prices
  const KEY = "msclassicCatalog.v1";

  // Seed catalogue. Add more with the panel (paste a cozy.markets URL or an ID).
  const SEED = [
    { id: 85, name: "Earring LUK Scroll: Chaos", category: "Scroll", success: "10%", times_listed: 244, favorite: false },
    { id: 91, name: "Earring LUK Scroll: Greater", category: "Scroll", success: "10%", times_listed: 7007, favorite: false },
    { id: 97, name: "Earring LUK Scroll: Intermediate", category: "Scroll", success: "60%", times_listed: 18980, favorite: false },
    { id: 699, name: "Steel Slain", category: "Claw", favorite: true },
    { id: 1296, name: "Brown China Pants", category: "Bottom", favorite: false },
  ];

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const parseId = (text) => {
    const m = /\/items\/(\d+)/.exec(text) || /^\s*(\d+)\s*$/.exec(text);
    return m ? Number(m[1]) : null;
  };

  // ---- catalogue (chrome.storage.local, per browser) ----
  async function loadCatalog() {
    try {
      const got = await chrome.storage.local.get(KEY);
      if (Array.isArray(got[KEY])) return got[KEY];
    } catch { /* storage blocked: fall back to the seed */ }
    return SEED.map((x) => ({ ...x }));
  }
  async function saveCatalog(list) {
    try { await chrome.storage.local.set({ [KEY]: list }); } catch { /* not saved */ }
  }

  // ---- listings ----
  function toRow(row) {
    const s = row.stats || {};
    return {
      price: row.price,
      qty: row.qty ?? 1,
      watk: Number.isFinite(s.watk) ? s.watk : null,
      slots: Number.isFinite(s.slots) ? s.slots : null,
      max_slots: Number.isFinite(s.max_slots) ? s.max_slots : 7,
      sold: row.sold === true,
      confirmed: row.confirmed === true,
    };
  }

  async function captureItem(id, onStatus) {
    const rows = [];
    let page = 1, pages = 1;
    do {
      onStatus(`${id}: page ${page}${pages > 1 ? " of " + pages : ""}`);
      const url = `/api/items/${id}/sightings?page=${page}&size=50&sort=price&dir=asc&within=${WINDOW_SECONDS}&show=listed&group=1`;
      const resp = await fetch(url, { credentials: "same-origin" });
      if (!resp.ok) throw new Error(`item ${id}, page ${page}: HTTP ${resp.status}`);
      const json = await resp.json();
      for (const r of json.rows || []) rows.push(toRow(r));
      pages = Math.min(json.pages || 1, MAX_PAGES);
      page++;
      if (page <= pages) await sleep(DELAY_MS);
    } while (page <= pages);
    return rows;
  }

  function download(name, text) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: "application/json" }));
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }

  // ---- panel ----
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  async function init() {
    let catalog = await loadCatalog();
    const selected = new Set();

    const panel = document.createElement("div");
    panel.id = "msc-planner-panel";
    panel.style.cssText = "position:fixed;right:12px;bottom:12px;z-index:2147483647;width:340px;max-height:70vh;display:flex;flex-direction:column;background:#1b1f2a;color:#eee;border-radius:10px;font:13px system-ui;box-shadow:0 2px 12px #000a";
    panel.innerHTML = `
      <div style="padding:8px 10px;display:flex;justify-content:space-between;align-items:center">
        <b>Planner export (24 h)</b><button id="pp-min" type="button">–</button>
      </div>
      <div id="pp-body" style="padding:0 10px 10px;overflow:auto">
        <input id="pp-search" placeholder="Search name or ID" style="width:100%;box-sizing:border-box;margin-bottom:6px">
        <div style="display:flex;gap:6px;margin-bottom:6px">
          <input id="pp-add" placeholder="Paste URL or ID to add" style="flex:1">
          <button id="pp-add-go" type="button">Add</button>
        </div>
        <label style="font-size:12px"><input id="pp-favs" type="checkbox"> Favourites only</label>
        <div id="pp-list" style="margin:6px 0;max-height:40vh;overflow:auto"></div>
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          <button id="pp-all" type="button">Select shown</button>
          <button id="pp-none" type="button">Clear</button>
          <button id="pp-scan" type="button"><b>Scan selected</b></button>
        </div>
        <div id="pp-status" style="margin-top:6px;font-size:12px;white-space:pre-wrap"></div>
      </div>`;
    document.body.appendChild(panel);
    const $ = (id) => panel.querySelector(id);
    const status = (t) => { $("#pp-status").textContent = t; };

    function visible() {
      const q = $("#pp-search").value.trim().toLowerCase();
      const favs = $("#pp-favs").checked;
      return catalog.filter((it) =>
        (!favs || it.favorite) &&
        (!q || it.name.toLowerCase().includes(q) || String(it.id).includes(q)));
    }

    function render() {
      const rows = visible();
      $("#pp-list").innerHTML = rows.length ? rows.map((it) => `
        <div style="display:grid;grid-template-columns:auto auto 1fr auto;gap:6px;align-items:center;padding:3px 0;border-bottom:1px solid #333">
          <input type="checkbox" data-sel="${it.id}" ${selected.has(it.id) ? "checked" : ""}>
          <button type="button" data-fav="${it.id}" title="Favourite" style="background:none;border:0;color:${it.favorite ? "#f5c542" : "#777"};font-size:15px">★</button>
          <span title="${esc(it.category || "")}">${esc(it.name)}<br><small style="opacity:.6">ID ${it.id}${it.success ? " · " + esc(it.success) : ""}</small></span>
          <span>
            <a href="https://cozy.markets/items/${it.id}" style="color:#9cf" title="Open item page">open</a>
            <button type="button" data-del="${it.id}" title="Remove from list" style="background:none;border:0;color:#f88">×</button>
          </span>
        </div>`).join("") : `<div style="opacity:.6">No items. Add one with an ID or URL.</div>`;
    }

    $("#pp-search").addEventListener("input", render);
    $("#pp-favs").addEventListener("change", render);
    $("#pp-min").addEventListener("click", () => {
      const b = $("#pp-body");
      b.style.display = b.style.display === "none" ? "" : "none";
    });

    $("#pp-list").addEventListener("click", async (e) => {
      const fav = e.target.closest("[data-fav]");
      const del = e.target.closest("[data-del]");
      if (fav) {
        const it = catalog.find((x) => x.id === Number(fav.dataset.fav));
        it.favorite = !it.favorite;
      } else if (del) {
        const id = Number(del.dataset.del);
        catalog = catalog.filter((x) => x.id !== id);
        selected.delete(id);
      } else return;
      await saveCatalog(catalog);
      render();
    });
    $("#pp-list").addEventListener("change", (e) => {
      const cb = e.target.closest("[data-sel]");
      if (!cb) return;
      const id = Number(cb.dataset.sel);
      cb.checked ? selected.add(id) : selected.delete(id);
    });

    $("#pp-add-go").addEventListener("click", async () => {
      const id = parseId($("#pp-add").value);
      if (!id) return status("Not an ID or cozy.markets item URL.");
      if (!catalog.some((x) => x.id === id)) {
        const name = $("#pp-add").value.includes("cozy.markets") ? `Item ${id}` : `Item ${id}`;
        catalog.push({ id, name, favorite: false });
        await saveCatalog(catalog);
      }
      $("#pp-add").value = "";
      status(`Added ${id}. Rename it later in the planner (names come from the item page).`);
      render();
    });

    $("#pp-all").addEventListener("click", () => {
      visible().forEach((it) => selected.add(it.id));
      render();
    });
    $("#pp-none").addEventListener("click", () => { selected.clear(); render(); });

    $("#pp-scan").addEventListener("click", async () => {
      const ids = [...selected];
      if (!ids.length) return status("Tick at least one item.");
      const btn = $("#pp-scan");
      btn.disabled = true;
      const out = [];
      try {
        for (const id of ids) {
          const it = catalog.find((x) => x.id === id) || { id, name: `Item ${id}` };
          const rows = await captureItem(id, status);
          out.push({ item_id: id, item_name: it.name, category: it.category || null, rows });
          status(`Scanned ${out.length} of ${ids.length}: ${it.name} (${rows.length} listings)`);
        }
        const stamp = new Date().toISOString().replace(/[:.]/g, "-");
        download(`cozy-scan-24h-${stamp}.json`, JSON.stringify({
          format: "msclassic-market-v2",
          source: "cozy.markets",
          window: "24 hours",
          window_seconds: WINDOW_SECONDS,
          captured_at: new Date().toISOString(),
          items: out,
        }, null, 2));
        status(`Done: ${out.length} items, ${out.reduce((a, b) => a + b.rows.length, 0)} listings saved.`);
      } catch (err) {
        status(`Stopped: ${err.message}. Nothing saved for the items not finished.`);
      } finally {
        btn.disabled = false;
      }
    });

    render();
  }

  init();
})();
