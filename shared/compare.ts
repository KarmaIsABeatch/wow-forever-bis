/** Comparisons for the character page: what a swap changes, and what the best players wear in a slot. */
import { groupOfSlot, isMainHandCapable, isOffHandOnly } from "./gamedata.js";
import type { EquipSlot, Item, TopGearSpec } from "./types.js";

function totals(items: Item[]): Map<string, number> {
  const out = new Map<string, number>();
  const add = (stat: string, n: number | undefined) => n && out.set(stat, (out.get(stat) ?? 0) + n);
  for (const i of items) {
    for (const [stat, n] of Object.entries(i.stats)) add(stat, n);
    add("ARMOR", i.armor);
    add("WEAPON_DPS", i.weapon?.dps);
  }
  return out;
}

/** Stat changes when `to` takes the place of `from` (none, one, or both weapons for a two-hander). Null when some stats aren't known. */
export function statDiff(from: Item[], to: Item): { stat: string; diff: number }[] | null {
  if ([...from, to].some((i) => i.statsUnknown)) return null;
  const [before, after] = [totals(from), totals([to])];
  return [...new Set([...after.keys(), ...before.keys()])]
    .map((stat) => ({ stat, diff: Math.round(((after.get(stat) ?? 0) - (before.get(stat) ?? 0)) * 10) / 10 }))
    .filter((x) => x.diff)
    .sort((a, b) => b.diff - a.diff);
}

/** What a spec's top players wear in a slot, most worn first, in % of them. Each hand gets what it can hold. */
export function topFor(slot: EquipSlot, top: TopGearSpec | undefined, items: Record<string, Item>): { id: number; share: number }[] {
  const fits = (type: string) => (slot === "main_hand" ? isMainHandCapable(type) : slot === "off_hand" ? type === "WEAPON" || isOffHandOnly(type) : true);
  return (top?.slots[groupOfSlot(slot)] ?? [])
    .filter((e) => items[e.id] && fits(items[e.id].inventoryType))
    .map((e) => ({ id: e.id, share: Math.round((e.n / top!.players) * 100) }));
}
