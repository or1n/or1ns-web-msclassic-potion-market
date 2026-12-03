// MSClassic Planner Export (cozy.markets item pages). Runs only when YOU press a button on a page you opened.
// It reads the same listings API the page uses, one page at a time, 100 ms apart, capped at MAX_PAGES.
// It keeps only what the planner needs: price, W.Att, slots, time window, and when it was captured.
// Shop names and usernames are NOT exported.
(() => {
  const MAX_PAGES = 200;
  const DELAY_MS = 100;
  const WINDOWS = { "1 day": 86400, "7 days": 604800, "30 days": 2592000 };
  const itemId = Number((location.pathname.match(/\/items\/(\d+)/) || [])[1]) || null;
  if (!itemId) return;

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // Stats come as an object (watk, slots, ...). Missing values stay empty; rows with no W.Att are kept but flagged.
  function toRow(row) {
    const s = row.stats || {};
    const slots = Number.isFinite(s.slots) ? s.slots : null;
    return {
      price: row.price,
      qty: row.qty ?? 1,
      watk: Number.isFinite(s.watk) ? s.watk : null,
      slots,
      max_slots: Number.isFinite(s.max_slots) ? s.max_slots : 7,
      sold: row.sold === true,
      confirmed: row.confirmed === true,
    };
  }

  async function capture(within, status) {
    const rows = [];
    let page = 1, pages = 1;
    do {
      status(`Reading page ${page}${pages > 1 ? " of " + pages : ""}…`);
      const url = `/api/items/${itemId}/sightings?page=${page}&size=50&sort=price&dir=asc&within=${within}&show=listed&group=1`;
      const resp = await fetch(url, { credentials: "same-origin" });
      if (!resp.ok) throw new Error(`Page ${page}: HTTP ${resp.status}`);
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

  // Panel: one button per window, so each export is labelled with its time window.
  const panel = document.createElement("div");
  panel.style.cssText = "position:fixed;right:12px;bottom:12px;z-index:2147483647;background:#1b1f2a;color:#eee;padding:10px;border-radius:8px;font:13px system-ui;width:250px;box-shadow:0 2px 10px #0008";
  panel.innerHTML = `<b>Planner export · item ${itemId}</b>
    <div style="font-size:11px;opacity:.75;margin:4px 0">Reads listings you can see. 100 ms per page. Shop names are not saved.</div>
    ${Object.keys(WINDOWS).map((w) => `<button data-w="${w}" type="button" style="margin:2px 4px 2px 0">${w}</button>`).join("")}
    <div id="pe-status" style="margin-top:6px;font-size:12px"></div>`;
  document.body.appendChild(panel);
  const status = (t) => { panel.querySelector("#pe-status").textContent = t; };

  panel.querySelectorAll("button[data-w]").forEach((btn) => btn.addEventListener("click", async () => {
    const label = btn.dataset.w;
    btn.disabled = true;
    try {
      const rows = await capture(WINDOWS[label], status);
      const out = {
        format: "msclassic-market-v2",
        source: "cozy.markets",
        item_id: itemId,
        item_name: (document.querySelector("h1") || {}).textContent?.trim() || "",
        window: label,
        window_seconds: WINDOWS[label],
        captured_at: new Date().toISOString(),
        page_url: location.href,
        rows,
      };
      const stamp = out.captured_at.replace(/[:.]/g, "-");
      download(`cozy-${itemId}-${label.replace(" ", "")}-${stamp}.json`, JSON.stringify(out, null, 2));
      status(`Exported ${rows.length} listings (${label}).`);
    } catch (err) {
      status(`Stopped: ${err.message}. Nothing exported.`);
    } finally {
      btn.disabled = false;
    }
  }));
})();
