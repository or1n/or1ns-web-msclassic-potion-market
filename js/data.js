// Loads the local dataset. Replace or extend data/items.json; no network calls here.
export async function loadItems(url = "data/items.json") {
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(`Could not load ${url} (${res.status})`);
  const data = await res.json();
  if (!Array.isArray(data.items)) throw new Error("items.json has no items array");
  return data;
}
