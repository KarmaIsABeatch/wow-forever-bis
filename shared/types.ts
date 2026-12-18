/**
 * Data shapes shared by the sync script (writer) and the website (reader).
 * Everything the website shows comes from JSON files of these shapes in web/public/data/.
 */

/** A text in both site languages. */
export interface L10n {
  en: string;
  fr: string;
}

export type Role = "tank" | "healer" | "dps";
/** Warcraft Logs ranks healers by healing (hps) and everyone else by damage (dps). */
export type Metric = "dps" | "hps";

export interface Boss {
  /** Warcraft Logs encounter id. */
  id: number;
  name: L10n;
}

export interface Zone {
  /** Warcraft Logs zone id (3001 Onyxia's Lair, 3002 Hyjal Summit, 3003 Barrow Deeps). */
  id: number;
  name: L10n;
  bosses: Boss[];
}

export type ConsumableKind = "flask" | "elixir" | "food" | "weapon" | "potion" | "rune" | "explosive" | "buff";
/** What the consumables score checks on each boss pull. */
export type Requirement = "flaskOrElixir" | "food" | "weapon";

/** A consumable seen in the logs. Key: "s<spell id>" (buffs and casts) or "w<enchant id>" (weapon oils and stones). */
export interface ConsumableInfo {
  kind: ConsumableKind;
  name: string;
}

/** web/public/data/meta.json */
export interface Meta {
  guild: { name: string; url: string };
  generatedAt: string;
  /** Last run that read Warcraft Logs without errors. */
  lastSuccessAt: string;
  /** Raid nights (reports) shown. */
  reports: number;
  /** First day of logs shown (YYYY-MM-DD). */
  since: string;
  errors: string[];
  points?: { spent: number; limit: number };
}

/** A raider's parses on one boss. Parses are Warcraft Logs percentiles (0-100). */
export interface BossStats {
  kills: number;
  best: number;
  median: number;
  last: number;
  /** Time of the last kill (ms). */
  lastDate: number;
  /** Best dps or hps. */
  bestAmount: number;
}

/** Consumables over boss pulls. Shares are 0-100. */
export interface ConsumableStats {
  pulls: number;
  /** Average share of the required consumables present on a pull. */
  score: number | null;
  flaskOrElixir: number | null;
  food: number | null;
  weapon: number | null;
  /** Potions used per pull. */
  potions: number;
  /** Runes, explosives and other buffs (juju, grog...) per pull. */
  extras: number;
}

/** Parses of one raid week (weeks start on Wednesday, the EU reset). */
export interface WeekPoint {
  /** Wednesday of that week, YYYY-MM-DD. */
  week: string;
  /** Average parse of the week's kills. */
  avg: number;
  kills: number;
  /** Average item level on those kills. */
  ilvl: number | null;
}

export interface RaiderSummary {
  /** URL key, e.g. "kalyth-valewind". */
  key: string;
  /** As in the logs: "Kalyth Valewind". */
  name: string;
  /** Warcraft Logs class name, e.g. "Warrior", "DemonHunter" style (no spaces). */
  cls: string;
  /** Most played spec on kills, e.g. "Fury"; "" when unknown. */
  spec: string;
  role: Role;
  /** In the guild's roster (Blizzard API). */
  member: boolean;
  /** Raid nights present. */
  nights: number;
  kills: number;
  /** Encounter id -> parses. */
  bosses: Record<string, BossStats>;
  weeks: WeekPoint[];
  /** Item level on the latest kill or pull. */
  ilvl: number | null;
  consumables: ConsumableStats;
  /** Deaths on kills, times first to die on a pull, boss pulls present. */
  deaths: { onKills: number; first: number; pulls: number };
}

export interface NightSummary {
  code: string;
  url: string;
  start: number;
  end: number;
  zone: number | null;
  pulls: number;
  kills: number;
  /** Bosses killed, in kill order. */
  bosses: number[];
  /** Raiders present. */
  raiders: number;
  avgParse: number | null;
  consumables: number | null;
  deathsOnKills: number;
}

/** web/public/data/summary.json */
export interface Summary {
  generatedAt: string;
  zones: Zone[];
  /** Newest first. */
  nights: NightSummary[];
  raiders: RaiderSummary[];
  required: Requirement[];
  consumables: Record<string, ConsumableInfo>;
  /** Consumable key -> boss pulls where a raider had or used it (counted pulls only). */
  usage: Record<string, number>;
}

export interface PullRaider {
  parse?: number;
  amount?: number;
  metric?: Metric;
  ilvl?: number;
  spec?: string;
  /** Consumable keys present at the pull or used during it, with counts for casts. */
  used: Record<string, number>;
  /** Required consumables missing on this pull. */
  missing: Requirement[];
  death?: { t: number; by: string | null; first: boolean };
}

export interface NightPull {
  /** Fight id in the report. */
  id: number;
  boss: number;
  kill: boolean;
  /** Ms after the report start. */
  start: number;
  /** Seconds. */
  duration: number;
  /** Boss health left on a wipe (0-100). */
  bossPct: number | null;
  /** Counted in the consumables score (long enough, wipes allowed by config). */
  counted: boolean;
  /** Raider key -> what they did. */
  raiders: Record<string, PullRaider>;
}

/** web/public/data/nights/<code>.json */
export interface NightDetail {
  code: string;
  url: string;
  start: number;
  end: number;
  zone: number | null;
  raiders: { key: string; name: string; cls: string; role: Role; spec: string }[];
  pulls: NightPull[];
}

export interface RaiderKill {
  night: string;
  pull: number;
  boss: number;
  date: number;
  parse: number;
  amount: number;
  metric: Metric;
  ilvl: number | null;
  spec: string;
}

export interface RaiderNight {
  code: string;
  date: number;
  zone: number | null;
  pulls: number;
  kills: number;
  avgParse: number | null;
  score: number | null;
  /** Share of counted pulls (0-100) with each requirement met. */
  met: Partial<Record<Requirement, number>>;
  /** Consumable key -> pulls where it was present or uses during pulls. */
  used: Record<string, number>;
  potions: number;
  deaths: number;
}

/** web/public/data/raiders/<key>.json */
export interface RaiderDetail {
  key: string;
  name: string;
  cls: string;
  role: Role;
  spec: string;
  kills: RaiderKill[];
  /** Newest first. */
  nights: RaiderNight[];
}
