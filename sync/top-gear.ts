/**
 * What the top players of each spec wear, from Warcraft Logs (forever.warcraftlogs.com).
 *
 * For each spec with a `wcl` mapping in config/stat-weights.json we read the top 100 rankings of the
 * last boss of each new raid, with their gear, and keep only how many different players wear each item
 * in each slot. Never names: Warcraft Logs' API terms and the players' privacy. A spec is refreshed
 * about once a day, a few specs per sync, so the free key's points per hour are never used up.
 * Everything here is optional: no key, an error or an empty answer leaves the last data in place.
 */
import type { WclClient } from "./wcl.js";
import type { CatalogItem, Quality, SlotGroup, SpecWeights, TopGearSpec } from "../shared/types.js";

type Json = any; // Raw GraphQL answers

/** Last boss of each new raid: their rankings show the most complete gear. */
export const TOP_GEAR_ENCOUNTERS: { id: number; name: string }[] = [
  { id: 3349, name: "Hyjal Summit: The Wild King" },
  { id: 3488, name: "The Barrow Deeps: Umbrinoth" },
];
/** A spec's data is refreshed when it is older than this. */
const MAX_AGE_HOURS = 22;
/** Rankings with gear cost about 7 points; we keep a margin. */
const POINTS_PER_QUERY = 8;
/** Share of the hourly points one sync may use. */
const BUDGET_SHARE = 0.6;
/** Items kept per slot in the cache. */
const KEEP_PER_SLOT = 12;

/** Gear index in a ranking -> slot group (3 = shirt, skipped). */
const GEAR_SLOT: Record<number, SlotGroup> = {
  0: "head", 1: "neck", 2: "shoulder", 4: "chest", 5: "waist", 6: "legs", 7: "feet", 8: "wrist", 9: "hands",
  10: "finger", 11: "finger", 12: "trinket", 13: "trinket", 14: "back", 15: "weapons", 16: "weapons", 17: "ranged",
};
const GEAR_INVENTORY_TYPE: Record<number, string> = {
  0: "HEAD", 1: "NECK", 2: "SHOULDER", 4: "CHEST", 5: "WAIST", 6: "LEGS", 7: "FEET", 8: "WRIST", 9: "HAND",
  10: "FINGER", 11: "FINGER", 12: "TRINKET", 13: "TRINKET", 14: "CLOAK", 15: "WEAPON", 16: "WEAPONOFFHAND", 17: "RANGED",
};
const QUALITY: Record<string, Quality> = {
  poor: "POOR", common: "COMMON", "common-white": "COMMON", uncommon: "UNCOMMON", rare: "RARE", epic: "EPIC", legendary: "LEGENDARY",
};

/** What the logs tell about an item (for items no other source knows, and for item levels). */
export interface LogItem {
  name: string;
  quality: Quality;
  itemLevel?: number;
  /** Inventory type guessed from the slot it was worn in. */
  inventoryType: string;
}

/** data/top-gear.json: the cache, committed by the workflow like data/catalog.json. */
export interface TopGearCache {
  specs: Record<string, TopGearSpec>;
  items: Record<string, LogItem>;
}

const RANKINGS_QUERY = `query($id: Int!, $cls: String, $spec: String, $metric: CharacterRankingMetricType) {
  worldData { encounter(id: $id) { characterRankings(className: $cls, specName: $spec, metric: $metric, includeCombatantInfo: true) } }
}`;

export interface TopGearRun {
  refreshed: string[];
  errors: string[];
  queries: number;
  /** Points left this hour when we started, or null when unknown. */
  pointsLeft: number | null;
}

/** Refreshes the stalest specs within the points budget. Mutates and returns `cache`. */
export async function refreshTopGear(
  wcl: WclClient,
  specs: Record<string, SpecWeights>,
  cache: TopGearCache,
  now = new Date(),
): Promise<TopGearRun> {
  const run: TopGearRun = { refreshed: [], errors: [], queries: 0, pointsLeft: null };
  const limit = await wcl.rateLimit();
  if (!limit) {
    run.errors.push("Warcraft Logs: no answer to the rate limit query (key opted into the new limits?)");
    return run;
  }
  run.pointsLeft = Math.round(limit.limitPerHour - limit.pointsSpentThisHour);
  let budget = Math.floor((limit.limitPerHour * BUDGET_SHARE - limit.pointsSpentThisHour) / POINTS_PER_QUERY);

  const age = (key: string) => {
    const t = cache.specs[key]?.fetchedAt;
    return t ? (now.getTime() - Date.parse(t)) / 3600_000 : Infinity;
  };
  const due = Object.entries(specs)
    .filter(([key, s]) => s.wcl && age(key) > MAX_AGE_HOURS)
    .sort(([a], [b]) => age(b) - age(a));

  for (const [key, spec] of due) {
    if (budget < TOP_GEAR_ENCOUNTERS.length) break;
    const wear = new Map<SlotGroup, Map<number, number>>();
    const seen = new Set<string>();
    let failed = false;
    for (const enc of TOP_GEAR_ENCOUNTERS) {
      budget--;
      run.queries++;
      const r = await wcl.query<Json>(RANKINGS_QUERY, {
        id: enc.id, cls: spec.wcl!.className, spec: spec.wcl!.specName,
        ...(spec.wcl!.metric ? { metric: spec.wcl!.metric } : {}), // default: dps
      });
      const rankings: Json[] = r.data?.worldData?.encounter?.characterRankings?.rankings ?? [];
      if (!r.ok) {
        run.errors.push(`Warcraft Logs ${key} on ${enc.name}: ${r.errors.join("; ")}`);
        failed = true;
        if (r.status === 429 || r.errors.some((e) => /rate|points|limit/i.test(e))) budget = 0;
        break;
      }
      for (const rk of rankings) {
        // Names only to count each player once across bosses: never stored
        const who = `${rk?.name ?? ""}|${rk?.server?.name ?? rk?.server ?? ""}`;
        if (seen.has(who)) continue;
        seen.add(who);
        const perPlayer = new Map<SlotGroup, Set<number>>();
        (rk?.gear ?? []).forEach((g: Json, i: number) => {
          const group = GEAR_SLOT[i];
          const id = Number(g?.id);
          if (!group || !Number.isInteger(id) || id <= 0) return;
          if (!perPlayer.has(group)) perPlayer.set(group, new Set());
          perPlayer.get(group)!.add(id);
          if (!cache.items[id]) {
            cache.items[id] = {
              name: String(g?.name ?? id), quality: QUALITY[String(g?.quality)] ?? "EPIC",
              ...(Number(g?.itemLevel) > 1 ? { itemLevel: Number(g.itemLevel) } : {}),
              inventoryType: GEAR_INVENTORY_TYPE[i],
            };
          }
        });
        for (const [group, ids] of perPlayer) {
          if (!wear.has(group)) wear.set(group, new Map());
          const m = wear.get(group)!;
          for (const id of ids) m.set(id, (m.get(id) ?? 0) + 1);
        }
      }
    }
    if (failed || !seen.size) continue; // keep the older data
    const slots: TopGearSpec["slots"] = {};
    for (const [group, m] of wear) {
      slots[group] = [...m].sort((a, b) => b[1] - a[1]).slice(0, KEEP_PER_SLOT).map(([id, n]) => ({ id, n }));
    }
    cache.specs[key] = { players: seen.size, encounters: TOP_GEAR_ENCOUNTERS.map((e) => e.id), fetchedAt: now.toISOString(), slots };
    run.refreshed.push(key);
  }
  return run;
}

/** Items worn by at least `minShare` of a spec's top players (the armor-type rule lets them through). */
export function popularItems(spec: TopGearSpec | undefined, minShare = 0.1): Set<number> {
  const out = new Set<number>();
  if (!spec?.players) return out;
  for (const list of Object.values(spec.slots)) for (const e of list ?? []) if (e.n / spec.players >= minShare) out.add(e.id);
  return out;
}

/** Name-only record for an item seen in the logs that no other source knows (not scored). */
export function stubFromLogs(id: number, info: LogItem): CatalogItem {
  return {
    id, name: { en: info.name, fr: info.name }, quality: info.quality, inventoryType: info.inventoryType,
    itemClass: ["WEAPON", "WEAPONOFFHAND", "RANGED"].includes(info.inventoryType) ? 2 : 4, itemSubclass: 0,
    subclassName: { en: "", fr: "" }, ...(info.itemLevel ? { itemLevel: info.itemLevel } : {}),
    stats: {}, origin: "logs", statsUnknown: true, updatedAt: new Date().toISOString(),
  };
}
