/** What the loot means for the guild and for one raider: counts over demand.json, loot.json and a wishlist. */
import type { DemandFile, Item, LootRaid, UpgradeEntry } from "./types.js";

export interface BossDemand {
  raid: string;
  boss: string;
  /** BiS pieces our raiders still miss there, counted once per raider and item. */
  bis: number;
  /** Raiders with at least one of them. */
  raiders: number;
}

export function bossDemand(loot: LootRaid[], demand: DemandFile): BossDemand[] {
  return loot.flatMap((raid) =>
    raid.bosses.map((boss) => {
      const wants = boss.items.flatMap((e) => (demand[e.itemId]?.want ?? []).filter((w) => w.bis));
      return { raid: raid.id, boss: boss.id, bis: wants.length, raiders: new Set(wants.map((w) => w.c)).size };
    }));
}

/** Items the most raiders miss for their BiS. A tier token stands for its pieces. */
export function mostWanted(loot: LootRaid[], demand: DemandFile, n: number): { itemId: number; count: number }[] {
  const pieces = new Set(loot.flatMap((r) => r.bosses.flatMap((b) => b.items.flatMap((e) => Object.values(e.tokenFor ?? {}).flat()))));
  return Object.entries(demand)
    .map(([id, d]) => ({ itemId: Number(id), count: d.want.filter((w) => w.bis).length }))
    .filter((x) => x.count > 0 && !pieces.has(x.itemId))
    .sort((a, b) => b.count - a.count)
    .slice(0, n);
}

export interface Target {
  raid: string;
  boss: string;
  bis: number[];
  upgrades: number[];
}

/** The bosses worth the trip for one raider, the ones with the most BiS pieces first. */
export function targetsFor(wishlist: UpgradeEntry[], items: Record<string, Item>): Target[] {
  const targets = new Map<string, Target>();
  for (const w of wishlist) {
    for (const s of items[w.itemId]?.sources ?? []) {
      if (s.type !== "raid" || !s.raid || !s.boss) continue;
      const key = `${s.raid}/${s.boss}`;
      if (!targets.has(key)) targets.set(key, { raid: s.raid, boss: s.boss, bis: [], upgrades: [] });
      const list = targets.get(key)![w.isBis ? "bis" : "upgrades"];
      if (!list.includes(w.itemId)) list.push(w.itemId);
    }
  }
  return [...targets.values()].sort((a, b) => b.bis.length - a.bis.length || b.upgrades.length - a.upgrades.length);
}
