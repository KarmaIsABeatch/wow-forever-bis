/** Comparisons for the character page: what a swap changes, and what the best players wear in a slot. */
import { groupOfSlot, isMainHandCapable, isOffHandOnly } from "./gamedata.js";
import type { CharacterData, EquipSlot, Item, TopGearSpec, UpgradeEntry } from "./types.js";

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
  if ([...from, to].some((i) => i.statsUnknown || i.spellPowerUnknown)) return null;
  const [before, after] = [totals(from), totals([to])];
  return [...new Set([...after.keys(), ...before.keys()])]
    .map((stat) => ({ stat, diff: Math.round(((after.get(stat) ?? 0) - (before.get(stat) ?? 0)) * 10) / 10 }))
    .filter((x) => x.diff)
    .sort((a, b) => b.diff - a.diff);
}

/** Each hand gets the weapons it can hold. */
const holds = (slot: EquipSlot, type: string) => (slot === "main_hand" ? isMainHandCapable(type) : slot === "off_hand" ? type === "WEAPON" || isOffHandOnly(type) : true);

/** What a spec's top players wear in a slot, most worn first, in % of them. */
export function topFor(slot: EquipSlot, top: TopGearSpec | undefined, items: Record<string, Item>): { id: number; share: number }[] {
  return (top?.slots[groupOfSlot(slot)] ?? [])
    .filter((e) => items[e.id] && holds(slot, items[e.id].inventoryType))
    .map((e) => ({ id: e.id, share: Math.round((e.n / top!.players) * 100) }));
}

/** The other pieces that would help in this very slot (not in the other ring's, trinket's or hand's), `target` left out. */
export function othersFor(slot: EquipSlot, { gear, wishlist }: Pick<CharacterData, "gear" | "wishlist">, items: Record<string, Item>, target?: number): UpgradeEntry[] {
  const worn = gear.find((g) => g.slot === slot)?.itemId;
  return wishlist.filter((w) =>
    w.slot === groupOfSlot(slot) && w.itemId !== target && holds(slot, items[w.itemId]?.inventoryType ?? "") && (worn ? w.replaces.includes(worn) : !w.replaces.length));
}
