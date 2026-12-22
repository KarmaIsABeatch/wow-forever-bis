/**
 * What the site remembers from one run to the next (data/history.json): when each piece was first seen
 * on each raider, and the guild's progress day by day. Blizzard only tells what is worn now.
 */
import type { DayPoint, RaiderInput } from "../shared/types.js";

export interface History {
  /** ISO time of the first run. */
  since: string;
  /** Raider id -> item id -> ISO time it was first seen; "" when it was there the first time we looked. */
  gear: Record<string, Record<string, string>>;
  days: DayPoint[];
}

const DAYS_KEPT = 120;

/**
 * Adds what the raiders wear now. A raider we never saw starts with everything as known ("" = no date); one who
 * is missing today keeps their dates, so coming back isn't news.
 */
export function updateHistory(h: History | null, raiders: RaiderInput[], now: string): History {
  const gear: History["gear"] = { ...h?.gear };
  for (const r of raiders) {
    const before = h?.gear[r.id];
    const seen = { ...before };
    for (const { itemId } of r.gear) seen[itemId] ??= before ? now : "";
    gear[r.id] = seen;
  }
  return { since: h?.since ?? now, gear, days: h?.days ?? [] };
}

/** One point per day: a later run of the same day replaces the earlier one. */
export function addDay(days: DayPoint[], today: DayPoint): DayPoint[] {
  return [...days.filter((x) => x.d !== today.d), today].slice(-DAYS_KEPT);
}
