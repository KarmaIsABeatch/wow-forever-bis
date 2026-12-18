/**
 * Data shapes shared by the sync script (writer) and the website (reader).
 * Everything the website shows comes from JSON files of these shapes in public/data/.
 */

/** A text in both site languages. */
export interface L10n {
  en: string;
  fr: string;
}

export type Quality = "POOR" | "COMMON" | "UNCOMMON" | "RARE" | "EPIC" | "LEGENDARY" | "ARTIFACT" | "HEIRLOOM";

/** Where an item drops / comes from. Filled from config/loot/*.json and config/item-sources.json. */
export interface ItemSource {
  type: "raid" | "dungeon" | "crafted" | "reputation" | "quest" | "pvp" | "world" | "other";
  /** Raid id from config/loot (e.g. "onyxia") when type is "raid". */
  raid?: string;
  /** Boss id within that raid. */
  boss?: string;
  /** Free text, e.g. dungeon or faction name. */
  note?: string;
}

export interface CatalogItem {
  id: number;
  name: L10n;
  quality: Quality;
  /** Blizzard inventory type, e.g. HEAD, FINGER, TWOHWEAPON, WEAPONMAINHAND. */
  inventoryType: string;
  itemClass: number; // 2 = weapon, 4 = armor
  itemSubclass: number;
  subclassName: L10n;
  itemLevel?: number;
  requiredLevel?: number;
  armor?: number;
  /** Stat type -> value. Includes stats parsed from "Equip:" text (see parsedStats). */
  stats: Record<string, number>;
  /** Stat types that came from parsing "Equip:" text rather than the stats list. */
  parsedStats?: string[];
  weapon?: { min: number; max: number; speed: number; dps: number };
  /** "Equip:" / "Use:" / "Chance on hit:" lines. */
  spells?: L10n[];
  /** Playable class ids allowed to use it (absent = everyone). */
  classes?: number[];
  uniqueEquipped?: boolean;
  /** "Unique-Equipped: <category> (1)" group text, used to avoid two of the same category. */
  limitCategory?: string;
  icon?: string;
  sources?: ItemSource[];
  /** Where the stats came from. */
  origin: "equipment" | "addon" | "static" | "manual" | "atlasloot";
  /** True when we only know the name/slot (from AtlasLoot): it can't be scored yet. */
  statsUnknown?: boolean;
  /** ISO time the record was last refreshed from the API. */
  updatedAt: string;
}

/** Slot groups used for BiS and upgrades. */
export type SlotGroup =
  | "head" | "neck" | "shoulder" | "back" | "chest" | "wrist" | "hands" | "waist" | "legs" | "feet"
  | "finger" | "trinket" | "weapons" | "ranged";

/** Concrete equipment slot (as in the character equipment payload, lowercased). */
export type EquipSlot =
  | "head" | "neck" | "shoulder" | "back" | "chest" | "wrist" | "hands" | "waist" | "legs" | "feet"
  | "finger_1" | "finger_2" | "trinket_1" | "trinket_2" | "main_hand" | "off_hand" | "ranged";

export interface EquippedItem {
  slot: EquipSlot;
  itemId: number;
  enchant?: L10n;
  score: number;
}

export interface UpgradeEntry {
  itemId: number;
  slot: SlotGroup;
  /** score(candidate) - score(what it replaces). */
  gain: number;
  /** Item id(s) it would replace. */
  replaces: number[];
  isBis: boolean;
}

export interface BisSlot {
  slot: EquipSlot;
  itemId: number | null;
  score: number;
  /** True when the equipped item is (one of) the BiS item(s) for this slot. */
  owned: boolean;
  /** True when this pick came from a curated list in config/bis rather than the score. */
  curated: boolean;
}

export interface CharacterData {
  id: number;
  slug: string;
  name: string;
  surname: string;
  level: number;
  rank: number;
  classId: number;
  className: L10n;
  /** Key into stat weights, e.g. "shaman-restoration". */
  specKey: string;
  specName: L10n;
  specSource: "talents" | "override" | "default";
  talentPoints: { name: L10n; points: number }[];
  avatar?: string;
  equipped: EquippedItem[];
  bis: BisSlot[];
  /** 0..100: share of BiS slots already filled with the BiS item. */
  bisCompletion: number;
  /** Average item level of equipped items whose level is known. */
  avgItemLevel: number | null;
  itemLevelKnown: number;
  wishlist: UpgradeEntry[];
  /** ISO time of the last successful fetch for this character. */
  updatedAt: string;
  /** True when the latest sync failed for this character and older data is shown. */
  stale: boolean;
  staleReason?: string;
}

export interface RosterEntry {
  id: number;
  slug: string;
  name: string;
  surname: string;
  classId: number;
  className: L10n;
  specKey: string;
  specName: L10n;
  rank: number;
  avgItemLevel: number | null;
  bisCompletion: number;
  topUpgrades: UpgradeEntry[];
  updatedAt: string;
  stale: boolean;
  avatar?: string;
}

export interface LootItemRanking {
  itemId: number;
  /** Tier token: class id -> items it can be exchanged for. */
  tokenFor?: Record<string, number[]>;
  candidates: { characterId: number; gain: number; isBis: boolean; resolvedItemId: number }[];
}

export interface LootBoss {
  id: string;
  name: L10n;
  items: LootItemRanking[];
}

export interface LootRaid {
  id: string;
  name: L10n;
  size: number;
  bosses: LootBoss[];
}

export interface WeightsFile {
  provisional: boolean;
  note?: L10n;
  specs: Record<string, { classId: number; name: L10n; weights: Record<string, number> }>;
}

export interface Meta {
  guild: { name: string; slug: string; memberCount?: number };
  region: string;
  generatedAt: string;
  lastSuccessAt: string;
  raiderCount: number;
  staleCount: number;
  errors: string[];
  catalogSize: number;
  /** Stat types seen on items that have no weight anywhere (shown on About page). */
  unweightedStats: string[];
  /**
   * Last in-game export (imports/MinuitBisExport.lua). lootSource: "export" = raid loot lists the addon
   * read from AtlasLoot; "importer" = config/loot-atlasloot.json.
   */
  addonExport?: { items: number; locale: string; at?: string; lootSource?: "export" | "importer" };
}
