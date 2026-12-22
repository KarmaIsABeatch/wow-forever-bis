/** Who an item is for beyond the guild's own ranking: the guides' lists, top players, and our raiders of a spec. */
import type { BisFile, DemandFile, L10n, RosterEntry, TopGearFile } from "./types.js";

/** The specs whose guide lists the item. `list` is there when only another list than the main one has it. */
export function listedBy(itemId: number, bis: BisFile): { spec: string; list?: L10n }[] {
  return Object.entries(bis).flatMap(([spec, b]) => {
    const at = b.lists.findIndex((l) => l.slots.some((s) => s.itemId === itemId));
    return at < 0 ? [] : [{ spec, ...(at ? { list: b.lists[at].name } : {}) }];
  });
}

/** The specs whose top players wear the item, in % of them, biggest share first. */
export function topShares(itemId: number, top: TopGearFile): { spec: string; share: number }[] {
  return Object.entries(top.specs)
    .flatMap(([spec, s]) => {
      const worn = Object.values(s.slots).flat().find((e) => e.id === itemId);
      return worn ? [{ spec, share: Math.round((worn.n / s.players) * 100) }] : [];
    })
    .sort((a, b) => b.share - a.share);
}

/** Our raiders of a spec, by character id: who wears a piece of its list, who misses it. */
export function slotStatus(itemId: number, spec: string, roster: RosterEntry[], demand: DemandFile): { worn: number[]; missing: number[] } {
  const wearers = new Set(demand[itemId]?.worn);
  const ids = roster.filter((r) => r.specKey === spec).map((r) => r.id);
  return { worn: ids.filter((id) => wearers.has(id)), missing: ids.filter((id) => !wearers.has(id)) };
}
