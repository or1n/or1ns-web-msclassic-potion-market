// Price history, compared fairly: meso per HP or MP point, not the raw price, so a 39-meso Red Potion and a
// 550-meso Unagi sit on one scale. Pure: no DOM.
//
// - Imports a few minutes apart (cozy.markets' potions and food files) count as one moment.
// - At each moment every item has its newest known price (an item missing from one export keeps its last price).
// - Implausible prices (model.suspectReason: mesos being traded) never count.
import { suspectReason, BASELINE } from "./model.js";

const SAME_MOMENT_MS = 10 * 60 * 1000;

/** Snapshots grouped into moments: [{ t, snaps }], oldest first. */
export function moments(snapshots) {
  const list = [...snapshots].sort((a, b) => a.taken_at.localeCompare(b.taken_at));
  const out = [];
  for (const s of list) {
    const t = Date.parse(s.taken_at);
    const last = out[out.length - 1];
    if (last && t - last.end <= SAME_MOMENT_MS) { last.snaps.push(s); last.end = t; last.t = t; }
    else out.push({ t, end: t, snaps: [s] });
  }
  return out;
}

/** Meso per point for one market entry, or null when it has no price or does not count. */
export function perPoint(ref, item) {
  const value = ref.effect?.value;
  if (!item || item.typical == null || !value) return null;
  if (suspectReason(ref, item.typical)) return null;
  return item.typical / value;
}

/**
 * One item over time, only where an import really priced it.
 * -> [{ t, typical, perPt, sales, source, suspect }]
 */
export function itemTrend(ref, snapshots) {
  const out = [];
  for (const m of moments(snapshots)) {
    let it = null;
    for (const s of m.snaps) it = s.items.find((i) => i.name === ref.name) ? { ...s.items.find((i) => i.name === ref.name), source: s.source } : it;
    if (!it || it.typical == null) continue;
    out.push({ t: m.t, typical: it.typical, perPt: perPoint(ref, it), sales: it.sales ?? null, source: it.source || "meso.watch", suspect: suspectReason(ref, it.typical) });
  }
  return out;
}

const median = (xs) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/**
 * A group ("HP", "MP" or "all") over time.
 * counts(ref, item) decides which items take part (the page's sales filter), so the history matches the ranking.
 * -> { series: [{ key, name, points: [{ t, y, note }] }], rows: [{ ref, first, last, change, points }] }
 */
/** @param {any} reference @param {any[]} snapshots @param {any} group @param {(ref: any, it: any) => boolean} [counts] */
export function groupTrend(reference, snapshots, group, counts = () => true) {
  const types = group === "all" ? ["HP", "MP"] : [group];
  const refs = reference.filter((r) => types.includes(r.effect?.type));
  const known = new Map();             // name -> newest item so far
  const perItem = new Map(refs.map((r) => [r.name, []]));
  const series = [];
  for (const type of types) {
    series.push({ key: `best-${type}`, type, name: `Cheapest ${type}`, points: [] });
    series.push({ key: `median-${type}`, type, name: `Typical ${type} (median)`, points: [] });
  }
  for (const m of moments(snapshots)) {
    for (const s of m.snaps) for (const it of s.items) known.set(it.name, { ...it, source: s.source || it.source });
    const now = { HP: [], MP: [] };
    for (const ref of refs) {
      const it = known.get(ref.name);
      const pp = perPoint(ref, it);
      if (pp == null || !counts(ref, it)) continue;
      now[ref.effect.type].push({ ref, pp });
      const fresh = m.snaps.some((s) => s.items.some((i) => i.name === ref.name));
      if (fresh) perItem.get(ref.name).push({ t: m.t, y: pp });
    }
    for (const type of types) {
      const list = now[type];
      if (!list.length) continue;
      const best = list.reduce((a, b) => (b.pp < a.pp ? b : a));
      series.find((x) => x.key === `best-${type}`).points.push({ t: m.t, y: best.pp, note: best.ref.name });
      series.find((x) => x.key === `median-${type}`).points.push({ t: m.t, y: median(list.map((x) => x.pp)), note: `${list.length} items` });
    }
  }
  const rows = refs
    .map((ref) => {
      const points = perItem.get(ref.name);
      if (!points.length) return null;
      const first = points[0].y, last = points[points.length - 1].y;
      return { ref, first, last, change: points.length > 1 && first ? (last - first) / first : null, points, vsBaseline: last / BASELINE[ref.effect.type] };
    })
    .filter(Boolean)
    .sort((a, b) => a.ref.effect.type.localeCompare(b.ref.effect.type) || a.last - b.last);
  return { series: series.filter((s) => s.points.length), rows };
}
