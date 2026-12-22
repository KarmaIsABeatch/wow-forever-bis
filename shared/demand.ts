/** What the loot means for the guild and for one raider: counts over demand.json, loot.json and a wishlist. */
import { isOffHandOnly } from "./gamedata.js";
import type { Candidate, DemandFile, Item, LootEntry, LootRaid, UpgradeEntry } from "./types.js";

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

/** BiS pieces our raiders still miss in a raid: an item that several bosses drop counts once. */
export function raidBis(raid: LootRaid, demand: DemandFile): number {
  const ids = new Set(raid.bosses.flatMap((b) => b.items.map((e) => e.itemId)));
  return [...ids].reduce((n, id) => n + (demand[id]?.want.filter((w) => w.bis).length ?? 0), 0);
}

/** True while nobody can say who gains from a drop: its stats, or those of one of the pieces a token gives, aren't all known. */
export function statsMissing(entry: Pick<LootEntry, "itemId" | "tokenFor">, items: Record<string, Item>): boolean {
  return [entry.itemId, ...Object.values(entry.tokenFor ?? {}).flat()].some((id) => !items[id] || !!items[id].statsUnknown || !!items[id].spellPowerUnknown);
}

/** An off hand for someone who holds a two-hander: its gain only exists with a one-hander. */
export const needsOneHander = (want: Pick<Candidate, "gain" | "replaces">, item: Item | undefined): boolean =>
  want.gain === null && !want.replaces.length && !!item && !item.statsUnknown && isOffHandOnly(item.inventoryType);

/** True when some of an item's raiders are in order of the item level they wear, because nobody can tell their gain. */
export function rankedByLevel(itemId: number, want: Candidate[], items: Record<string, Item>): boolean {
  return want.some((w) => w.gain === null && !needsOneHander(w, items[w.piece ?? itemId]));
}

/** A boss's items: the ones someone wants (most BiS lists first), the ones whose stats nobody knows, the ones nobody gains from. */
export function sortLoot(entries: LootEntry[], demand: DemandFile, items: Record<string, Item>): { wanted: number[]; unknown: number[]; nobody: number[] } {
  const want = (id: number) => demand[id]?.want ?? [];
  const bis = (id: number) => want(id).filter((w) => w.bis).length;
  const rest = entries.filter((e) => !want(e.itemId).length);
  const unknown = rest.filter((e) => statsMissing(e, items));
  return {
    wanted: entries.map((e) => e.itemId).filter((id) => want(id).length).sort((a, b) => bis(b) - bis(a) || (want(b)[0].gain ?? 0) - (want(a)[0].gain ?? 0)),
    unknown: unknown.map((e) => e.itemId),
    nobody: rest.filter((e) => !unknown.includes(e)).map((e) => e.itemId),
  };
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
