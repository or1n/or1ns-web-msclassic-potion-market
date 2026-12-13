/** The HP and MP each potion restores, as the game client says (hub game items: spec.hp / spec.mp), laid over the dataset by name.
 *  gameItems = [{ game_id, name, spec, icon }]. Items the client does not know keep their own values. Pure. */
export function withGameEffects(items, gameItems = []) {
  const byName = new Map(gameItems.filter((g) => g?.name && g.spec).map((g) => [g.name.toLowerCase(), g]));
  return items.map((i) => {
    const g = byName.get(String(i.name).toLowerCase()), t = i.effect?.type, v = g ? Number(g.spec[String(t).toLowerCase()]) : NaN;
    if (!g || !Number.isFinite(v) || v <= 0) return i;
    return { ...i, effect: { ...i.effect, value: v, source: "game client" }, game_id: g.game_id, game_icon: g.icon };
  });
}
// Loads the local dataset. Replace or extend data/items.json; no network calls here.
export async function loadItems(url = "data/items.json") {
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(`Could not load ${url} (${res.status})`);
  const data = await res.json();
  if (!Array.isArray(data.items)) throw new Error("items.json has no items array");
  return data;
}
