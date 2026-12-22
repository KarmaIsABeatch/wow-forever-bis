/**
 * Reads imports/MinuitBisExport.lua (SavedVariables written by the in-game addon in addon/MinuitBisExport)
 * and turns each exported item into a CatalogItem. The game client knows every item, including the new
 * Forever raid loot that Blizzard's web API lacks.
 */
import type { CatalogItem, L10n, Quality } from "../shared/types.js";
import { slotGroupOf } from "../shared/gamedata.js";
import { normalizeStatType, parseEquipText } from "./catalog.js";
import { buildLoot, type AtlasRaid, type AtlasTierSet, type LootConfig } from "./atlasloot.js";

type LuaValue = string | number | boolean | null | LuaTable;
interface LuaTable { [key: string]: LuaValue }

/** Minimal parser for WoW SavedVariables files: `Name = { ["k"] = v, [1] = v, v, ... }`. */
export function parseSavedVariables(src: string): Record<string, LuaValue> {
  let i = 0;
  const ws = () => {
    for (;;) {
      while (i < src.length && /\s/.test(src[i])) i++;
      if (src.startsWith("--", i)) {
        while (i < src.length && src[i] !== "\n") i++;
      } else break;
    }
  };
  const str = (): string => {
    const q = src[i++];
    let out = "";
    while (i < src.length && src[i] !== q) {
      if (src[i] === "\\") {
        const c = src[++i];
        const map: Record<string, string> = { n: "\n", t: "\t", r: "\r", "\\": "\\", '"': '"', "'": "'" };
        if (/\d/.test(c)) {
          const m = src.slice(i).match(/^\d{1,3}/)![0];
          out += String.fromCharCode(Number(m));
          i += m.length;
          continue;
        }
        out += map[c] ?? c;
        i++;
      } else out += src[i++];
    }
    i++;
    return out;
  };
  const value = (): LuaValue => {
    ws();
    const c = src[i];
    if (c === "{") return table();
    if (c === '"' || c === "'") return str();
    const m = src.slice(i).match(/^(-?\d+(?:\.\d+)?(?:[eE][-+]?\d+)?|true|false|nil)/);
    if (!m) throw new Error(`Unexpected '${src.slice(i, i + 20)}' at ${i}`);
    i += m[0].length;
    if (m[0] === "true") return true;
    if (m[0] === "false") return false;
    if (m[0] === "nil") return null;
    return Number(m[0]);
  };
  const table = (): LuaTable => {
    i++; // {
    const t: LuaTable = {};
    let n = 1;
    for (;;) {
      ws();
      if (src[i] === "}") { i++; return t; }
      let key: string;
      if (src[i] === "[") {
        i++;
        const k = value();
        ws(); i++; // ]
        ws(); i++; // =
        key = String(k);
      } else {
        const m = src.slice(i).match(/^([A-Za-z_]\w*)\s*=/);
        if (m) { key = m[1]; i += m[0].length; } else key = String(n++);
      }
      t[key] = value();
      ws();
      if (src[i] === "," || src[i] === ";") i++;
    }
  };
  const out: Record<string, LuaValue> = {};
  for (;;) {
    ws();
    if (i >= src.length) break;
    const m = src.slice(i).match(/^([A-Za-z_]\w*)\s*=/);
    if (!m) throw new Error(`Unexpected '${src.slice(i, i + 20)}' at ${i}`);
    i += m[0].length;
    out[m[1]] = value();
  }
  return out;
}

const QUALITIES: Quality[] = ["POOR", "COMMON", "UNCOMMON", "RARE", "EPIC", "LEGENDARY", "ARTIFACT", "HEIRLOOM"];
// RESISTANCE0_NAME is base armor; RESISTANCE2..6 repeat ITEM_MOD_<school>_RESISTANCE_SHORT, so they are skipped.
const RESIST: Record<string, string> = { RESISTANCE0_NAME: "ARMOR_BASE" };
// Class names as they appear on "Classes:" tooltip lines (English and French clients)
const CLASS_NAMES: Record<string, number> = {
  warrior: 1, guerrier: 1, guerrière: 1, paladin: 2, hunter: 3, chasseur: 3, chasseresse: 3, rogue: 4, voleur: 4, voleuse: 4,
  priest: 5, prêtre: 5, prêtresse: 5, shaman: 7, chaman: 7, chamane: 7, mage: 8, warlock: 9, démoniste: 9, druid: 11, druide: 11, druidesse: 11,
};
const SPELL_LINE = /^(Equip|Use|Chance on hit|Équipé|Utiliser|Chances quand vous touchez)\s*:/i;

/** GetItemStats key -> our stat type, e.g. ITEM_MOD_CRIT_RATING_SHORT -> CRIT_RATING. */
export function statKey(k: string): string | null {
  if (RESIST[k]) return RESIST[k];
  const m = k.match(/^ITEM_MOD_(.+?)(_SHORT)?$/);
  if (!m) return null;
  if (m[1] === "DAMAGE_PER_SECOND") return "DPS";
  return normalizeStatType(m[1]);
}

export interface AddonExport {
  locale: string;
  finishedAt?: number;
  items: Map<number, CatalogItem>;
  /** Raid loot lists the addon read from AtlasLoot at export time (absent with the built-in list). */
  loot?: LootConfig;
  /** Problems found in those lists, e.g. a tier token name we can't map to classes. */
  lootWarnings?: string[];
}

/** Lua array-like table -> JS array, in index order. */
function arr(t: LuaValue | undefined): LuaValue[] {
  if (!t || typeof t !== "object") return [];
  return Object.keys(t)
    .filter((k) => /^\d+$/.test(k))
    .sort((a, b) => Number(a) - Number(b))
    .map((k) => t[k]);
}

/** db.loot (saved by addon v2 from AtlasLoot's memory) -> our loot config. */
function lootFromExport(raw: LuaValue | undefined): (LootConfig & { warnings: string[] }) | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const raids: AtlasRaid[] = arr(raw.raids).map((r) => {
    const rt = r as LuaTable;
    return {
      name: String(rt.name ?? ""),
      size: Number(rt.size ?? 0),
      bosses: arr(rt.bosses).map((b) => {
        const bt = b as LuaTable;
        return {
          name: String(bt.name ?? ""),
          items: arr(bt.items).map((e) => {
            const [id, name, slot, quality] = arr(e);
            return { id: Number(id), name: String(name ?? ""), slot: String(slot ?? ""), quality: Number(quality ?? 4) };
          }),
        };
      }),
    };
  }).filter((r) => r.name);
  if (!raids.length) return undefined;
  const tier1: AtlasTierSet[] = arr(raw.tier1).map((t) => ({
    classToken: String((t as LuaTable).class ?? ""),
    raid: arr((t as LuaTable).raid).map(Number),
  }));
  return buildLoot(raids, tier1);
}

export function readAddonExport(src: string, englishNames: Record<number, string> = {}): AddonExport | null {
  const vars = parseSavedVariables(src);
  const db = vars.MinuitBisExportDB as LuaTable | undefined;
  if (!db || typeof db.items !== "object" || db.items === null) return null;
  const locale = String(db.locale ?? "enUS");
  const isFr = locale === "frFR";
  const lootFound = lootFromExport(db.loot);
  // AtlasLoot's names are English whatever the client language (and newer than the importer's copy)
  englishNames = { ...englishNames };
  for (const [id, info] of Object.entries(lootFound?.items ?? {})) englishNames[Number(id)] = info.name;
  const items = new Map<number, CatalogItem>();
  for (const [idStr, raw] of Object.entries(db.items as LuaTable)) {
    const e = raw as LuaTable;
    const id = Number(idStr);
    if (!id || typeof e !== "object" || e === null) continue;
    const equipLoc = String(e.equipLoc ?? "").replace(/^INVTYPE_/, "");
    const inventoryType = equipLoc === "2HWEAPON" ? "TWOHWEAPON" : equipLoc || "NON_EQUIP";
    const stats: Record<string, number> = {};
    let dps = 0;
    let armor: number | undefined;
    for (const [k, v] of Object.entries((e.stats as LuaTable) ?? {})) {
      const key = statKey(k);
      if (!key || typeof v !== "number") continue;
      if (key === "DPS") dps = v;
      else if (key === "ARMOR_BASE") armor = v;
      else stats[key] = (stats[key] ?? 0) + v;
    }
    // Ignore lines other addons add to tooltips (owner names, icons, colours)
    const lines = Object.values((e.tooltip as LuaTable) ?? {}).map(String).filter((l) => !/\|A:|\|T|\|c[0-9a-f]{8}/i.test(l));
    const spellsRaw = lines.filter((l) => SPELL_LINE.test(l));
    const spells: L10n[] = spellsRaw.map((l) => ({ en: isFr ? "" : l, fr: isFr ? l : "" }));
    // Equip: text parsing only works on English tooltips
    if (!isFr) {
      for (const [k, v] of Object.entries(parseEquipText(spellsRaw))) if (stats[k] === undefined) stats[k] = v;
    }
    const classLine = lines.find((l) => /^Classes\s*:/i.test(l));
    const classes = classLine
      ?.replace(/^Classes\s*:\s*/i, "")
      .split(/[,،]/)
      .map((x) => CLASS_NAMES[x.trim().toLowerCase()])
      .filter((x): x is number => !!x);
    const speedLine = lines.find((l) => /(Speed|Vitesse)\s*:?\s*\d/.test(l));
    const speed = speedLine ? Number(speedLine.match(/(\d+[.,]\d+)/)?.[1]?.replace(",", ".") ?? 0) : 0;
    const name = String(e.name ?? id);
    const enName = isFr ? englishNames[id] ?? name : name;
    const item: CatalogItem = {
      id,
      name: { en: enName, fr: isFr ? name : enName },
      quality: QUALITIES[Number(e.quality ?? 4)] ?? "EPIC",
      inventoryType,
      itemClass: Number(e.classID ?? 0),
      itemSubclass: Number(e.subclassID ?? 0),
      subclassName: { en: "", fr: "" },
      stats,
      origin: "addon",
      updatedAt: new Date((Number(db.finishedAt ?? db.startedAt) || Date.now() / 1000) * 1000).toISOString(),
    };
    if (e.ilvl) item.itemLevel = Number(e.ilvl);
    if (e.reqLevel) item.requiredLevel = Number(e.reqLevel);
    if (armor) item.armor = armor;
    if (dps) item.weapon = { min: 0, max: 0, speed, dps: Math.round(dps * 10) / 10 };
    if (spells.length) item.spells = spells.map((s) => ({ en: s.en || s.fr, fr: s.fr || s.en }));
    if (classes?.length) item.classes = classes;
    if (lines.some((l) => /^Unique/i.test(l))) item.uniqueEquipped = true;
    // Nothing but a name, e.g. some relics: we can't say what it brings
    if (slotGroupOf(inventoryType) && !Object.keys(stats).length && !armor && !dps && !spells.length) item.statsUnknown = true;
    items.set(id, item);
  }
  const result: AddonExport = { locale, finishedAt: Number(db.finishedAt) || undefined, items };
  if (lootFound) {
    const { warnings, ...loot } = lootFound;
    result.loot = loot;
    result.lootWarnings = warnings;
  }
  return result;
}
