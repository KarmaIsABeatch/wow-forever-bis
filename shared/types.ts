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

/** Where an item comes from: the raid loot lists and config/item-sources.json. */
export interface ItemSource {
  type: "raid" | "dungeon" | "crafted" | "reputation" | "quest" | "pvp" | "vendor" | "world" | "other";
  /** Raid id (e.g. "hyjal-summit") when type is "raid". */
  raid?: string;
  /** Boss id within that raid; absent for trash. */
  boss?: string;
  /** Free text, e.g. dungeon and boss, or faction. */
  note?: string | L10n;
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
  /**
   * Where the stats came from. "guide": only the name, from a BiS list in config/bis;
   * "logs": only name, quality and item level, from gear in Warcraft Logs rankings.
   */
  origin: "equipment" | "addon" | "static" | "manual" | "atlasloot" | "guide" | "logs";
  /** True when we only know the name/slot (from AtlasLoot or a guide's BiS list): it can't be scored yet. */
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
  /** score(candidate) - score(what it replaces); null for a guide BiS item whose stats we don't know yet. */
  gain: number | null;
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
  /** True when this pick came from the spec's guide list (config/bis) rather than the score. */
  curated: boolean;
}

/** Where a spec's BiS list comes from (config/bis/<spec>.json). */
export interface BisSource {
  /** Site name, e.g. "Icy Veins". */
  name: string;
  /** List name on the page, e.g. "Full Raid Best in Slot". */
  list?: string;
  url: string;
  /** Date the guide was last updated (YYYY-MM-DD). */
  updated?: string;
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
  /** Hit / expertise / defense against their caps, for specs that have caps. */
  caps?: CapStatus[];
  /** Talents that changed the weights (English names, e.g. "Careful Aim"). */
  talentAdjust?: string[];
  avatar?: string;
  equipped: EquippedItem[];
  bis: BisSlot[];
  /** Guide the BiS list comes from; absent when the BiS is computed from the stat score. */
  bisSource?: BisSource;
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

/** One spec's top players (Warcraft Logs rankings): how many of them wear each item, per slot. */
export interface TopGearSpec {
  /** Different players counted. */
  players: number;
  /** Encounters whose rankings were read (Warcraft Logs encounter ids). */
  encounters: number[];
  /** ISO time of the query. */
  fetchedAt: string;
  /** Per slot group, most worn first: n = players wearing the item (a ring in either finger slot counts once). */
  slots: Partial<Record<SlotGroup, { id: number; n: number }[]>>;
}

/** web/public/data/top-gear.json */
export interface TopGearFile {
  generatedAt: string;
  source: { name: string; url: string };
  /** Spec key -> what its top players wear. */
  specs: Record<string, TopGearSpec>;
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
  /** gain is null for a guide BiS item whose stats we don't know yet. */
  candidates: { characterId: number; gain: number | null; isBis: boolean; resolvedItemId: number }[];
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

/** Stats with a cap: HIT and EXPERTISE in %, DEFENSE in defense skill (base 300 at level 60). */
export type CapGroup = "HIT" | "EXPERTISE" | "DEFENSE";

/** Past `cap`, the stat counts `after` x its weight. `talent` = % the usual talents add when they can't be read. */
export interface CapRule {
  cap: number;
  /** Share of the weight the stat keeps past the cap (0..1). */
  after: number;
  /** Hit % that talents usually give, used when the character's talents can't be read. */
  talent?: number;
  /** Spell hit (casters): talents that raise spell hit count. Without it, talents that only raise spell hit are ignored. */
  spell?: boolean;
}

export interface SpecWeights {
  classId: number;
  name: L10n;
  role?: "dps" | "tank" | "healer";
  /** Talent tree slug when it differs from the key (Feral Combat is split into cat and bear). */
  tree?: string;
  /** Guide the weights follow. */
  source?: { name: string; url: string; updated: string };
  /** The guide's stat order, as written there. */
  priority?: L10n;
  caps?: Partial<Record<CapGroup, CapRule>>;
  /** Tank who keeps a one-hand weapon and a shield: no two-handers or other off-hands in BiS and upgrades. */
  shield?: boolean;
  /** Weights that replace the normal ones when the character has this talent (English name). */
  talentWeights?: Record<string, Record<string, number>>;
  /** Class and spec names on Warcraft Logs. */
  wcl?: { className: string; specName: string; metric?: "dps" | "hps" };
  weights: Record<string, number>;
}

export interface WeightsFile {
  provisional: boolean;
  note?: L10n;
  specs: Record<string, SpecWeights>;
}

/** Where a character stands against one cap (shown on the character page). */
export interface CapStatus {
  group: CapGroup;
  /** Total now: base + talents + gear, in % (defense: skill). */
  value: number;
  cap: number;
  /** Part that comes from gear. */
  gear: number;
  /** Part that comes from talents (read from the talents, or the guide's usual value). */
  talent: number;
  talentSource?: "talents" | "guide";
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
  /** How many raiders' talents could be read, and the talent texts that mention hit (to check the hit cap reading). */
  talentCheck?: { read: number; hitTexts: string[] };
  /** Warcraft Logs top players' gear: specs known, specs refreshed and queries made this run, points left this hour. */
  topGear?: { specs: number; refreshed: number; queries: number; pointsLeft: number | null };
}
