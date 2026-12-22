/**
 * Data shapes shared by the sync (writer) and the website (reader).
 * Everything the website shows comes from JSON files of these shapes in web/public/data/.
 */

/** A text in both site languages. */
export interface L10n {
  en: string;
  fr: string;
}

export type Quality = "POOR" | "COMMON" | "UNCOMMON" | "RARE" | "EPIC" | "LEGENDARY" | "ARTIFACT" | "HEIRLOOM";
export type Role = "tank" | "healer" | "dps";

/** Slot groups used for BiS and upgrades. */
export type SlotGroup =
  | "head" | "neck" | "shoulder" | "back" | "chest" | "wrist" | "hands" | "waist" | "legs" | "feet"
  | "finger" | "trinket" | "weapons" | "ranged";

/** Concrete equipment slot (as in the character equipment payload, lowercased). */
export type EquipSlot =
  | "head" | "neck" | "shoulder" | "back" | "chest" | "wrist" | "hands" | "waist" | "legs" | "feet"
  | "finger_1" | "finger_2" | "trinket_1" | "trinket_2" | "main_hand" | "off_hand" | "ranged";

// ---- Items ---------------------------------------------------------------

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

/** An item as the website knows it (items.json). */
export interface Item {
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
  /** True when we only know the name and slot: it can't be scored yet. */
  statsUnknown?: boolean;
  /** True for a caster's weapon read from Blizzard alone: its answers never give a weapon's spell power. */
  spellPowerUnknown?: boolean;
}

/** An item in the sync's own catalog (data/catalog.json). */
export interface CatalogItem extends Item {
  /**
   * Where the stats came from. "guide": only the name, from a BiS list in config/bis;
   * "logs": only name, quality and item level, from gear in Warcraft Logs rankings.
   */
  origin: "equipment" | "addon" | "static" | "manual" | "atlasloot" | "guide" | "logs";
  /** ISO time the record was last refreshed from the API. */
  updatedAt: string;
}

// ---- Raiders -------------------------------------------------------------

/** What the talents say, as the sync reads them. */
export interface TalentInfo {
  /** False when the payload has no talent list (the guides' usual values are used then). */
  found: boolean;
  /** English names of the talents the character has. */
  names: string[];
  /**
   * Hit % the talents give, read from their texts ("Improves your chance to hit by 3%"): `any` when the text
   * names no attack type, `spell` for "... to hit with (Shadow) spells", `physical` for melee or ranged only.
   */
  hit: { any: number; spell: number; physical: number };
}

/** One of a raider's two talent setups. */
export interface TalentSetup {
  talentPoints: { name: L10n; points: number }[];
  talents: TalentInfo;
}

/** What Blizzard answered about one raider, before any computing (data/raiders.json). The setup is their active one. */
export interface RaiderInput extends TalentSetup {
  id: number;
  slug: string;
  name: string;
  surname: string;
  level: number;
  rank: number;
  classId: number;
  /** The talents they switch to with dual specialization. */
  second?: TalentSetup;
  gear: WornItem[];
  avatar?: string;
  /** The character from head to foot, on nothing. */
  picture?: string;
  /** ISO time of the last successful read. */
  updatedAt: string;
  /** True when the latest read failed and this is what we knew before. */
  stale: boolean;
}

export interface WornItem {
  slot: EquipSlot;
  itemId: number;
  enchant?: L10n;
}

export interface UpgradeEntry {
  itemId: number;
  slot: SlotGroup;
  /** How much better the whole gear gets, in %; null when it can't be told (see Candidate). */
  gain: number | null;
  /** Item id(s) it would replace. */
  replaces: number[];
  isBis: boolean;
}

export interface BisSlot {
  slot: EquipSlot;
  itemId: number | null;
  /** True when it is worn (in either slot for rings and trinkets). */
  worn: boolean;
  /** True when this pick comes from the spec's guide list rather than from the score. */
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

/** Stats with a cap: HIT and EXPERTISE in %, DEFENSE in defense skill (base 300 at level 60). */
export type CapGroup = "HIT" | "EXPERTISE" | "DEFENSE";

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

/** characters/<id>.json */
export interface CharacterData {
  id: number;
  slug: string;
  name: string;
  surname: string;
  level: number;
  rank: number;
  classId: number;
  /** Key into the stat weights and BiS lists, e.g. "shaman-restoration". */
  specKey: string;
  specSource: "talents" | "override" | "default";
  /** The spec they switch to with dual specialization, when it is another one. */
  otherSpec?: string;
  talentPoints: { name: L10n; points: number }[];
  /** Hit / expertise / defense against their caps, for specs that have caps. */
  caps?: CapStatus[];
  /** Talents that changed the weights (English names, e.g. "Careful Aim"). */
  talentAdjust?: string[];
  avatar?: string;
  /** From head to foot, on nothing. */
  picture?: string;
  gear: WornItem[];
  bis: BisSlot[];
  /** They wear the gear of another spec than their talents: no gains. */
  otherSpecGear?: boolean;
  /** Average item level of worn items whose level is known. */
  ilvl: number | null;
  /** BiS pieces first, then the best upgrades of each slot. */
  wishlist: UpgradeEntry[];
  updatedAt: string;
  stale: boolean;
}

/** roster.json */
export interface RosterEntry {
  id: number;
  name: string;
  surname: string;
  classId: number;
  specKey: string;
  role: Role;
  rank: number;
  ilvl: number | null;
  bisWorn: number;
  bisTotal: number;
  /** Up to three items to aim for: BiS first, then the biggest gains. */
  next: number[];
  /** Epic or BiS pieces first seen on them in the last 14 days. */
  recent: number;
  updatedAt: string;
  stale: boolean;
  avatar?: string;
}

// ---- Loot ----------------------------------------------------------------

/** loot.json: what each boss drops. Who wants it is in demand.json. */
export interface LootRaid {
  id: string;
  name: L10n;
  size: number;
  bosses: LootBoss[];
}
export interface LootBoss {
  id: string;
  name: L10n;
  items: LootEntry[];
}
export interface LootEntry {
  itemId: number;
  /** Tier token: class id -> the pieces it can become. */
  tokenFor?: Record<string, number[]>;
}

/** One raider who would wear the item. */
export interface Candidate {
  /** Character id. */
  c: number;
  /**
   * How much better their whole gear gets, in %. Null when it can't be told: the item's stats or the spell power
   * of a weapon aren't known, an off-hand needs another weapon first, or they wear the gear of another spec.
   */
  gain: number | null;
  bis: boolean;
  /** For a tier token: the piece this raider would take. */
  piece?: number;
  replaces: number[];
}

/** demand.json: item id -> who wants it (BiS first, then gain) and who wears it already. */
export type DemandFile = Record<string, { want: Candidate[]; worn: number[] }>;

// ---- BiS lists -----------------------------------------------------------

/** bis.json: spec key -> its lists, the main one first (none for a spec without a guide). */
export type BisFile = Record<string, SpecBis>;
export interface SpecBis {
  classId: number;
  name: L10n;
  role: Role;
  source?: BisSource;
  lists: { name: L10n; slots: { slot: EquipSlot; itemId: number }[] }[];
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

/** top-gear.json */
export interface TopGearFile {
  generatedAt: string;
  source: { name: string; url: string };
  /** Spec key -> what its top players wear. */
  specs: Record<string, TopGearSpec>;
}

// ---- News ----------------------------------------------------------------

/** news.json: gear first seen on a raider after the first day, newest first, and the guild's progress per day. */
export interface NewsFile {
  /** ISO time of the first reading: everything worn then is not news. */
  since: string;
  items: NewsItem[];
  days: DayPoint[];
}
export interface NewsItem {
  /** Character id. */
  c: number;
  item: number;
  /** ISO time it was first seen. */
  at: string;
  bis: boolean;
}
export interface DayPoint {
  /** YYYY-MM-DD */
  d: string;
  ilvl: number | null;
  /** BiS pieces worn, out of all the raiders' BiS slots. */
  bis: number;
  total: number;
  raiders: number;
}

/** meta.json */
export interface Meta {
  guild: { name: string; slug: string; memberCount?: number };
  region: string;
  generatedAt: string;
  /** Last time Blizzard answered. */
  lastSuccessAt: string;
  raiderCount: number;
  staleCount: number;
  /** For the maintainers. Never names a player. */
  errors: string[];
  catalogSize: number;
  /** Stat types seen on items that no spec weighs. */
  unweightedStats: string[];
  /**
   * Last in-game export (imports/MinuitBisExport.lua). lootSource: "export" = raid loot lists the addon
   * read from AtlasLoot; "importer" = config/loot-atlasloot.json.
   */
  addonExport?: { items: number; locale: string; at?: string; lootSource?: "export" | "importer" };
  /** Warcraft Logs top players' gear: specs known, specs refreshed and queries made this run, points left this hour. */
  topGear?: { specs: number; refreshed: number; queries: number; pointsLeft: number | null };
}

// ---- Stat weights (config/stat-weights.json, sync only) --------------------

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
  role?: Role;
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
