/**
 * Numbers computed from one raid night's file (web/public/data/nights/<code>.json) and from the summary:
 * each raider's night (parses, consumables, deaths) and the recap the home page shows. Pure, so the
 * website and the tests share it.
 */
import type { ConsumableInfo, Metric, NightDetail, PullRaider, RaiderSummary, Requirement } from "./types.js";

/** A boss pull shorter than this is a reset, not a wipe (same rule as the consumables score). */
export const MIN_WIPE_SECONDS = 20;
/** A requirement met on fewer than this share of counted pulls goes on the "to fix" list. */
const TO_FIX_BELOW = 0.7;
const BEST_PARSES = 5;
const TO_FIX_MAX = 5;
const FIRST_DEATHS_MIN = 2;
const FIRST_DEATHS_MAX = 3;

export interface NightRow {
  raider: NightDetail["raiders"][number];
  /** Pull id -> what the raider did, kills only. */
  byPull: Map<number, PullRaider>;
  /** Average parse over the night's kills, 1 decimal. */
  avg: number | null;
  /** Average share of the required consumables over counted pulls, whole percent. */
  score: number | null;
  /** Counted pulls where the raider's buffs are known. */
  counted: number;
  /** Counted pulls with each requirement met. */
  met: Partial<Record<Requirement, number>>;
  potions: number;
  /** Deaths on every pull of the night. */
  deaths: number;
  /** Times first to die on a pull. */
  firsts: number;
}

export interface NightRecap {
  pulls: number;
  kills: number;
  wipes: number;
  durationS: number;
  avgParse: number | null;
  bestParses: { key: string; boss: number; parse: number; amount: number | null; metric: Metric | null }[];
  toFix: { key: string; missing: { req: Requirement; n: number }[]; of: number }[];
  /** Raiders on the "to fix" list beyond the ones shown. */
  toFixMore: number;
  firstDeaths: { key: string; n: number }[];
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null);
const round1 = (x: number | null) => (x === null ? null : Math.round(x * 10) / 10);

export function nightRows(night: NightDetail, required: Requirement[], consumables: Record<string, ConsumableInfo>): NightRow[] {
  return night.raiders.map((raider) => {
    const mine = night.pulls.flatMap((p) => (p.raiders[raider.key] ? [{ p, d: p.raiders[raider.key] }] : []));
    const counted = mine.filter((x) => x.p.counted && (Object.keys(x.d.used).length > 0 || x.d.missing.length > 0));
    const kills = mine.filter((x) => x.p.kill);
    const parses = kills.flatMap((x) => (typeof x.d.parse === "number" ? [x.d.parse] : []));
    const met: Partial<Record<Requirement, number>> = {};
    for (const req of required) met[req] = counted.filter((x) => !x.d.missing.includes(req)).length;
    const scores = counted.map((x) => (100 * (required.length - x.d.missing.length)) / (required.length || 1));
    const potions = counted.reduce(
      (sum, x) => sum + Object.entries(x.d.used).reduce((s, [k, n]) => s + (consumables[k]?.kind === "potion" ? n : 0), 0),
      0,
    );
    const deaths = mine.filter((x) => x.d.death);
    const score = mean(scores);
    return {
      raider,
      byPull: new Map(kills.map((x) => [x.p.id, x.d])),
      avg: round1(mean(parses)),
      score: score === null ? null : Math.round(score),
      counted: counted.length,
      met,
      potions,
      deaths: deaths.length,
      firsts: deaths.filter((x) => x.d.death!.first).length,
    };
  });
}

export function nightRecap(night: NightDetail, rows: NightRow[]): NightRecap {
  const kills = night.pulls.filter((p) => p.kill);
  const bossOf = new Map(night.pulls.map((p) => [p.id, p.boss]));

  const best: NightRecap["bestParses"] = [];
  for (const row of rows) {
    let top: NightRecap["bestParses"][number] | null = null;
    for (const [pullId, d] of row.byPull) {
      if (typeof d.parse !== "number") continue;
      if (!top || d.parse > top.parse || (d.parse === top.parse && (d.amount ?? 0) > (top.amount ?? 0))) {
        top = { key: row.raider.key, boss: bossOf.get(pullId) ?? 0, parse: d.parse, amount: d.amount ?? null, metric: d.metric ?? null };
      }
    }
    if (top) best.push(top);
  }
  best.sort((a, b) => b.parse - a.parse || (b.amount ?? 0) - (a.amount ?? 0));

  const toFix = rows
    .filter((r) => r.counted > 0)
    .map((r) => ({
      key: r.raider.key,
      name: r.raider.name,
      missing: (Object.entries(r.met) as [Requirement, number][])
        .filter(([, n]) => n / r.counted < TO_FIX_BELOW)
        .map(([req, n]) => ({ req, n: r.counted - n })),
      of: r.counted,
    }))
    .filter((r) => r.missing.length > 0)
    .sort((a, b) => b.missing.reduce((s, m) => s + m.n, 0) - a.missing.reduce((s, m) => s + m.n, 0) || a.name.localeCompare(b.name));

  return {
    pulls: night.pulls.length,
    kills: kills.length,
    wipes: night.pulls.filter((p) => !p.kill && p.duration >= MIN_WIPE_SECONDS).length,
    durationS: Math.round((night.end - night.start) / 1000),
    avgParse: round1(mean(kills.flatMap((p) => Object.values(p.raiders).flatMap((d) => (typeof d.parse === "number" ? [d.parse] : []))))),
    bestParses: best.slice(0, BEST_PARSES),
    toFix: toFix.slice(0, TO_FIX_MAX).map(({ key, missing, of }) => ({ key, missing, of })),
    toFixMore: Math.max(0, toFix.length - TO_FIX_MAX),
    firstDeaths: rows
      .filter((r) => r.firsts >= FIRST_DEATHS_MIN)
      .sort((a, b) => b.firsts - a.firsts || a.raider.name.localeCompare(b.raider.name))
      .slice(0, FIRST_DEATHS_MAX)
      .map((r) => ({ key: r.raider.key, n: r.firsts })),
  };
}

/** Change of the weekly average parse: latest raid week against the one before. */
export function weekDelta(r: RaiderSummary): number | null {
  const w = r.weeks;
  if (w.length < 2) return null;
  return Math.round((w[w.length - 1].avg - w[w.length - 2].avg) * 10) / 10;
}

/** Raiders of the night whose weekly average went up the most. */
export function mostImproved(raiders: RaiderSummary[], present: Set<string>, n = 3): { key: string; delta: number }[] {
  return raiders
    .filter((r) => present.has(r.key))
    .map((r) => ({ key: r.key, delta: weekDelta(r) }))
    .filter((x): x is { key: string; delta: number } => x.delta !== null && x.delta > 0)
    .sort((a, b) => b.delta - a.delta)
    .slice(0, n);
}
