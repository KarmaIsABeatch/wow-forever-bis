/**
 * Turns AtlasLoot Forever Edition's raid data (by Freezz, GPLv2) into our loot config.
 * Used by scripts/import-atlasloot.ts (reading the addon's Lua files) and by the sync
 * (reading the copy the in-game export addon saves from AtlasLoot's memory at each login).
 */
import type { L10n } from "../shared/types.js";

export interface AtlasEntry { id: number; name: string; slot: string; quality: number }
export interface AtlasRaid { name: string; size: number; bosses: { name: string; items: AtlasEntry[] }[] }
export interface AtlasTierSet { classToken: string; raid: number[] }

export interface LootConfig {
  raids: { id: string; name: L10n; size: number; bosses: { id: string; name: L10n; items: number[] }[] }[];
  tokens: Record<string, Record<string, number[]>>;
  items?: Record<string, { name: string; slot: string; quality: number }>;
}

export const slug = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

const CLASS_IDS: Record<string, number> = {
  WARRIOR: 1, PALADIN: 2, HUNTER: 3, ROGUE: 4, PRIEST: 5, SHAMAN: 7, MAGE: 8, WARLOCK: 9, DRUID: 11,
};
// From AtlasLoot's Data/Sets.lua: token group -> classes, token piece word -> index in the Tier 1 `raid` list
const GROUP: Record<string, string[]> = {
  Warden: ["HUNTER", "DRUID", "MAGE"],
  Sentinel: ["ROGUE", "PRIEST", "PALADIN"],
  Harbinger: ["WARRIOR", "SHAMAN", "WARLOCK"],
};
const PIECE: Record<string, number> = {
  Helm: 0, Crown: 0, Circlet: 0, Pauldrons: 1, Spaulders: 1, Mantle: 1, Shoulders: 1,
  Chestguard: 2, Breastplate: 2, Vestments: 2, Gloves: 3, Gauntlets: 3, Handguards: 3,
  Legguards: 4, Leggings: 4, Legplates: 4, Boots: 5, Sabatons: 5, Treads: 5,
};
// Rows that aren't gear
const SKIP_SLOTS = new Set(["", "Quest Item", "Bag"]);

export function buildLoot(
  raidsIn: AtlasRaid[],
  tier1: AtlasTierSet[],
): LootConfig & { items: NonNullable<LootConfig["items"]>; warnings: string[] } {
  const warnings: string[] = [];
  const items: NonNullable<LootConfig["items"]> = {};
  const tokenNames: Record<number, string> = {};
  const raids = raidsIn.map((r) => ({
    id: slug(r.name),
    name: { en: r.name, fr: r.name },
    size: r.size,
    bosses: r.bosses.map((b) => {
      const ids: number[] = [];
      for (const e of b.items) {
        if (!e.id || SKIP_SLOTS.has(e.slot)) continue;
        if (!ids.includes(e.id)) ids.push(e.id);
        items[e.id] = { name: e.name, slot: e.slot, quality: e.quality };
        if (e.slot === "Tier Token") tokenNames[e.id] = e.name;
      }
      return { id: slug(b.name), name: { en: b.name, fr: b.name }, items: ids };
    }),
  }));

  const sets = tier1.map((s) => ({ classId: CLASS_IDS[s.classToken], raid: s.raid }));
  const tokens: LootConfig["tokens"] = {};
  for (const [id, name] of Object.entries(tokenNames)) {
    const m = name.match(/^Corrupted (\w+) of the (\w+)$/);
    const piece = m ? PIECE[m[1]] : undefined;
    const classes = m ? GROUP[m[2]] : undefined;
    if (piece === undefined || !classes) {
      warnings.push(`Unknown token format: ${name} (${id})`);
      continue;
    }
    const map: Record<string, number[]> = {};
    for (const cls of classes) {
      const cid = CLASS_IDS[cls];
      const list = sets.filter((s) => s.classId === cid).map((s) => s.raid[piece]).filter(Boolean);
      if (list.length) map[String(cid)] = list;
    }
    tokens[id] = map;
  }
  return { raids, tokens, items, warnings };
}
