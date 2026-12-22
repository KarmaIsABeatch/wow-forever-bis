/**
 * Raid loot: AtlasLoot's lists (config/loot-atlasloot.json, or the copy the in-game addon saved)
 * with config/loot.json on top, and the class pieces each tier token turns into.
 */
import type { LootConfig } from "./atlasloot.js";
import type { L10n } from "../shared/types.js";

export interface LootOverlay {
  raids: {
    id: string;
    name?: L10n;
    size?: number;
    bosses?: { id: string; name?: L10n; items?: number[]; removeItems?: number[] }[];
  }[];
  tokens?: Record<string, Record<string, number | number[]>>;
  /** Name and "slot, type" of items AtlasLoot doesn't know (epic unless said otherwise). */
  items?: Record<string, { name: string; slot: string; quality?: number }>;
}

/** The imported loot with the officers' file on top. Raids and bosses come out in the overlay's order. */
export function mergeLoot(base: LootConfig, overlay: LootOverlay): LootConfig {
  const raids = structuredClone(base.raids);
  for (const o of overlay.raids) {
    let r = raids.find((x) => x.id === o.id);
    if (!r) raids.push((r = { id: o.id, name: o.name ?? same(o.id), size: o.size ?? 0, bosses: [] }));
    if (o.name) r.name = o.name;
    if (o.size) r.size = o.size;
    for (const ob of o.bosses ?? []) {
      let b = r.bosses.find((x) => x.id === ob.id);
      if (!b) r.bosses.push((b = { id: ob.id, name: ob.name ?? same(ob.id), items: [] }));
      if (ob.name) b.name = ob.name;
      const remove = new Set(ob.removeItems ?? []);
      b.items = [...new Set([...b.items, ...(ob.items ?? [])])].filter((id) => !remove.has(id));
    }
    r.bosses = inOrder(r.bosses, o.bosses);
  }
  const tokens = structuredClone(base.tokens ?? {});
  for (const [token, byClass] of Object.entries(overlay.tokens ?? {})) {
    tokens[token] = Object.fromEntries(Object.entries(byClass).map(([cls, ids]) => [cls, [ids].flat()]));
  }
  const items = { ...base.items };
  for (const [id, info] of Object.entries(overlay.items ?? {})) items[id] = { quality: 4, ...info };
  return { raids: inOrder(raids, overlay.raids), tokens, items };
}

/** The loot without the items nothing describes: they would show as a bare number leading nowhere. */
export function knownLoot(loot: LootConfig, known: (id: number) => boolean, errors: string[]): LootConfig {
  const raids = loot.raids.map((r) => ({
    ...r, bosses: r.bosses.map((b) => {
      for (const id of b.items) if (!known(id)) errors.push(`config/loot.json: item ${id} of "${b.id}" is unknown, so it is left out. Give its name and slot under "items"`);
      return { ...b, items: b.items.filter(known) };
    }),
  }));
  return { ...loot, raids };
}

const same = (s: string): L10n => ({ en: s, fr: s });
/** Entries listed in `order` first, in that order; the others keep their place after them. */
function inOrder<T extends { id: string }>(list: T[], order: { id: string }[] = []): T[] {
  const rank = new Map(order.map((o, i) => [o.id, i]));
  return [...list].sort((a, b) => (rank.get(a.id) ?? Infinity) - (rank.get(b.id) ?? Infinity) || 0);
}

/** How the raid tier pieces of each class are named (class id -> English name). */
export const TIER_SETS: Record<number, RegExp> = {
  1: / of Glory$/, 2: /^Justice /, 3: /^Wildstalker's /, 4: /^Grimstitch /, 5: / of Conviction$/,
  7: /^Spiritcaller /, 8: /^Manaflare /, 9: /^Demonheart /, 11: /^Grovekeeper /,
};
const TOKEN_CLASSES: Record<string, number[]> = { Warden: [3, 8, 11], Sentinel: [2, 4, 5], Harbinger: [1, 7, 9] };
const TOKEN_SLOTS: Record<string, string[]> = {
  Helm: ["HEAD"], Pauldrons: ["SHOULDER"], Chestguard: ["CHEST", "ROBE"], Gloves: ["HAND"], Leggings: ["LEGS"], Boots: ["FEET"],
};
/** The same sets exist as weaker dungeon versions (item level 60). */
const RAID_TIER_LEVEL = 65;
const FIRST_RAID_TIER_ID = 280000;

/** Which classes a token is for and which slot it fills, from its name ("Corrupted Helm of the Warden"). */
export function tokenGroup(name: string): { classes: number[]; slots: string[] } | null {
  const m = name.match(/^Corrupted (\w+) of the (\w+)$/);
  const slots = m && TOKEN_SLOTS[m[1]];
  const classes = m && TOKEN_CLASSES[m[2]];
  return slots && classes ? { classes, slots } : null;
}

export interface SeenItem { id: number; name: string; inventoryType: string; itemLevel?: number }

/**
 * Adds to each token the pieces seen in the game that nobody typed in: right set name, right slot,
 * raid version. New pieces so reach the loot pages by themselves.
 */
export function completeTokens(tokens: LootConfig["tokens"], items: NonNullable<LootConfig["items"]>, seen: Iterable<SeenItem>): LootConfig["tokens"] {
  const out = structuredClone(tokens);
  const pieces = [...seen].filter((i) => (i.itemLevel ? i.itemLevel >= RAID_TIER_LEVEL : i.id >= FIRST_RAID_TIER_ID));
  for (const [token, info] of Object.entries(items)) {
    const group = info.slot === "Tier Token" ? tokenGroup(info.name) : null;
    if (!group) continue;
    const byClass = (out[token] ??= {});
    for (const cls of group.classes) {
      const found = pieces.filter((i) => TIER_SETS[cls].test(i.name) && group.slots.includes(i.inventoryType)).map((i) => i.id);
      const ids = [...new Set([...(byClass[cls] ?? []), ...found])];
      if (ids.length) byClass[cls] = ids;
    }
  }
  return out;
}
