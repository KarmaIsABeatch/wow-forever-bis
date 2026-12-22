/**
 * Turns Blizzard item payloads (from /equipment or static /data/wow/item preview_item)
 * into our CatalogItem records.
 */
import { bareStat, isFighterStat, isSpellBonus, slotGroupOf } from "../shared/gamedata.js";
import type { CatalogItem, Item, L10n, Quality, SlotGroup } from "../shared/types.js";

type Json = any; // Raw Blizzard payloads

/** Localized object { en_GB, fr_FR, ... } or plain string -> { en, fr }. */
export function l10n(v: Json): L10n {
  if (v == null) return { en: "", fr: "" };
  if (typeof v === "string") return { en: v, fr: v };
  const en = v.en_GB ?? v.en_US ?? Object.values(v)[0] ?? "";
  const fr = v.fr_FR ?? en;
  return { en: String(en), fr: String(fr) };
}

/** Blizzard sometimes returns odd stat types like "BONUS_STAT_SPELL_DAMAGE_VS_UNDEAD,". */
export function normalizeStatType(t: string): string {
  const s = t.replace(/[^A-Z0-9_]/gi, "").toUpperCase();
  // "BONUS_STAT_SHADOW_DAMAGE_DONE" = +X shadow spell damage
  const school = s.match(/^(?:BONUS_STAT_)?(FIRE|FROST|SHADOW|ARCANE|NATURE|HOLY)_DAMAGE_DONE$/);
  if (school) return `SPELL_DAMAGE_${school[1]}`;
  return s;
}

const QUALITIES = ["POOR", "COMMON", "UNCOMMON", "RARE", "EPIC", "LEGENDARY", "ARTIFACT", "HEIRLOOM"] as const;
// Armor / weapon subclass ids by English name (as AtlasLoot writes them)
const ARMOR_SUB: Record<string, number> = { Cloth: 1, Leather: 2, Mail: 3, Plate: 4, Shield: 6, Libram: 7, Idol: 8, Totem: 9 };
const WEAPON_SUB: Record<string, number> = {
  Axe: 0, Bow: 2, Gun: 3, Mace: 4, Polearm: 6, Sword: 7, Staff: 10, "Fist Weapon": 13, Dagger: 15, Thrown: 16, Crossbow: 18, Wand: 19,
};
const TWO_HAND_SUB: Record<string, number> = { Axe: 1, Mace: 5, Sword: 8 };

const GUIDE_SLOT_TYPE: Partial<Record<SlotGroup, string>> = {
  head: "HEAD", neck: "NECK", shoulder: "SHOULDER", back: "CLOAK", chest: "CHEST", wrist: "WRIST", hands: "HAND",
  waist: "WAIST", legs: "LEGS", feet: "FEET", finger: "FINGER", trinket: "TRINKET", ranged: "RANGED",
};

/**
 * Name-only record for an item of a guide's BiS list (config/bis) that no other source knows yet.
 * It can be shown (name, icon) but not scored. The slot comes from where the list puts it:
 * weapons = [main hand, off hand] or a single two-hander. Quality is a guess (raid lists are epics).
 */
export function stubFromGuide(id: number, name: string, group: SlotGroup, index: number, count: number): CatalogItem {
  let inventoryType = GUIDE_SLOT_TYPE[group] ?? "";
  if (group === "weapons") inventoryType = index > 0 ? "WEAPONOFFHAND" : count > 1 ? "WEAPON" : "TWOHWEAPON";
  return {
    id, name: { en: name, fr: name }, quality: "EPIC", inventoryType,
    itemClass: group === "weapons" || group === "ranged" ? 2 : 4, itemSubclass: 0, subclassName: { en: "", fr: "" },
    stats: {}, origin: "guide", statsUnknown: true, updatedAt: new Date().toISOString(),
  };
}

/**
 * Stub record from AtlasLoot's "name / 'Slot, Type' / quality" when Blizzard's API has no data.
 * It can be shown (name, icon) but not scored.
 */
export function stubFromAtlasLoot(id: number, info: { name: string; slot: string; quality: number }): CatalogItem | null {
  const [where, type = ""] = info.slot.split(",").map((x) => x.trim());
  let inventoryType = "", itemClass = 4, itemSubclass = 0;
  const armorSlots: Record<string, string> = {
    Head: "HEAD", Neck: "NECK", Shoulder: "SHOULDER", Back: "CLOAK", Chest: "CHEST", Wrist: "WRIST", Hands: "HAND",
    Waist: "WAIST", Legs: "LEGS", Feet: "FEET", Finger: "FINGER", Trinket: "TRINKET", "Held In Off-hand": "HOLDABLE",
  };
  if (armorSlots[where]) {
    inventoryType = armorSlots[where];
    itemSubclass = where === "Back" ? 1 : ARMOR_SUB[type] ?? 0;
  } else if (where === "Relic") {
    inventoryType = "RELIC"; itemSubclass = ARMOR_SUB[type] ?? 0;
  } else if (where === "Off Hand" && type === "Shield") {
    inventoryType = "SHIELD"; itemSubclass = 6;
  } else if (["One-Hand", "Main Hand", "Off Hand", "Two-Hand", "Ranged", "Thrown"].includes(where)) {
    itemClass = 2;
    itemSubclass = where === "Two-Hand" ? TWO_HAND_SUB[type] ?? WEAPON_SUB[type] ?? 0 : WEAPON_SUB[type] ?? 0;
    inventoryType = { "One-Hand": "WEAPON", "Main Hand": "WEAPONMAINHAND", "Off Hand": "WEAPONOFFHAND", "Two-Hand": "TWOHWEAPON", Ranged: "RANGED", Thrown: "THROWN" }[where]!;
    if (where === "Ranged" && (type === "Gun" || type === "Crossbow" || type === "Wand")) inventoryType = "RANGEDRIGHT";
  } else if (where === "Tier Token") {
    inventoryType = "NON_EQUIP"; itemClass = 15;
  } else {
    return null;
  }
  return {
    id, name: { en: info.name, fr: info.name }, quality: QUALITIES[info.quality] ?? "EPIC",
    inventoryType, itemClass, itemSubclass, subclassName: { en: type, fr: type }, stats: {},
    origin: "atlasloot", statsUnknown: inventoryType !== "NON_EQUIP", updatedAt: new Date().toISOString(),
  };
}

/**
 * Some bonuses only appear as "Equip:" text. Parse the common Classic phrasings into stats.
 * Only used for stat types the stats list does not already have, to avoid double counting.
 */
// WoW Forever shows ratings as "Equip:" lines too (10 rating = 1%, seen in the in-game export), so the
// parsed values use the same stat keys as the stats list: a line that repeats a listed stat adds nothing.
const RATING_PER_PCT = 10;
const pct = (key: string) => (m: RegExpMatchArray) => ({ [key]: Math.round(parseFloat(m[1]) * RATING_PER_PCT) });
const EQUIP_PATTERNS: [RegExp, (m: RegExpMatchArray) => Record<string, number>][] = [
  [/damage and healing done by magical spells and effects by up to (\d+)/i, (m) => ({ SPELL_POWER: +m[1] })],
  [/Increases spell damage and healing by up to (\d+)/i, (m) => ({ SPELL_POWER: +m[1] })],
  [/healing done by spells and effects by up to (\d+)/i, (m) => ({ SPELL_HEALING_DONE: +m[1] })],
  [/healing done by up to (\d+) and damage done by up to (\d+) for all magical spells and effects/i, (m) => ({ SPELL_HEALING_DONE: +m[1], SPELL_DAMAGE_DONE: +m[2] })],
  [/damage done by (Fire|Frost|Shadow|Arcane|Nature|Holy) spells and effects by up to (\d+)/i, (m) => ({ [`SPELL_DAMAGE_${m[1].toUpperCase()}`]: +m[2] })],
  [/critical strike with spells by ([\d.]+)%/i, pct("CRIT_RATING")],
  [/chance to hit with spells by ([\d.]+)%/i, pct("HIT_RATING")],
  [/chance to get a critical strike by ([\d.]+)%/i, pct("CRIT_RATING")],
  [/chance to get a critical strike with (?:melee|ranged)(?: and ranged)? attacks by ([\d.]+)%/i, pct("CRIT_RATING")],
  [/chance to hit by ([\d.]+)%/i, pct("HIT_RATING")],
  [/chance to be Dodged or Parried by ([\d.]+)%/i, pct("EXPERTISE_RATING")],
  [/\+(\d+) ranged Attack Power/i, (m) => ({ RANGED_ATTACK_POWER: +m[1] })],
  [/\+(\d+) Attack Power/i, (m) => ({ ATTACK_POWER: +m[1] })],
  [/Restores (\d+) mana per 5 sec/i, (m) => ({ MANA_REGENERATION: +m[1] })],
  [/chance to dodge an attack by ([\d.]+)%/i, pct("DODGE_RATING")],
  [/chance to parry an attack by ([\d.]+)%/i, pct("PARRY_RATING")],
  [/chance to block attacks with a shield by ([\d.]+)%/i, (m) => ({ BLOCK_RATING: Math.round(parseFloat(m[1]) * 5) })],
  [/block value of your shield by (\d+)/i, (m) => ({ BLOCK_VALUE: +m[1] })],
  [/Increased Defense \+(\d+)/i, (m) => ({ DEFENSE_SKILL_RATING: +m[1] })],
];

/** A bonus against some creatures, in some places or for a moment is not a general stat. */
const CONDITION = /when fighting|against|vs\.?\s|Undead|Demons?|Beasts?|Dragonkin|Giants?|Elementals?|Humanoids?|\bwhile\b|\bareas?\b|for \d+ sec/i;

export function parseEquipText(lines: string[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const line of lines) {
    if (!/^Equip:/i.test(line.trim())) continue;
    for (const sentence of line.split(/(?<=\.)\s+/)) {
      if (CONDITION.test(sentence)) continue;
      const found = EQUIP_PATTERNS.map(([re, fn]) => [sentence.match(re), fn] as const).find(([m]) => m);
      if (found) for (const [k, v] of Object.entries(found[1](found[0]!))) out[k] = (out[k] ?? 0) + v;
    }
  }
  return out;
}

/** Stat lines parseEquipText leaves alone, with the stat Blizzard lists for them. */
const LISTED_LINES: [RegExp, string][] = [
  [/^Equip: Increases healing done by up to \d+ and damage done by up to \d+ for all /i, "SPELL_HEALING_DONE"],
  [/^Equip: Increases your attack speed and casting speed by [\d.]+%/i, "HASTE_RATING"],
  [/^Equip: \+\d+ (?:ranged )?Attack Power (?:against|when fighting) /i, "ATTACK_POWER_VS_"],
  [/^Equip: Increases damage done to \w+ by magical spells and effects by up to \d+/i, "SPELL_DAMAGE_VS_"],
  [/^Equip: Restores \d+ Health per 5 sec/i, "HEALTH_REGEN"],
  [/^Equip: Your spells pierce \d+ Magical Resistance/i, "SPELL_PENETRATION"],
];

/** The item's effects without the "Equip:" lines that only repeat its stats. */
export function effectLines(item: Item): L10n[] {
  const listed = Object.keys(item.stats);
  return (item.spells ?? []).filter(({ en }) => {
    if (/\.\s+\S/.test(en.trim())) return true; // says more than one thing
    if (Object.keys(parseEquipText([en])).some((k) => listed.includes(k))) return false;
    return !LISTED_LINES.some(([re, stat]) => re.test(en.trim()) && listed.some((k) => k.includes(stat)));
  });
}

/** Build a CatalogItem from an equipment entry or a static preview_item. */
export function itemFromPayload(
  p: Json,
  origin: CatalogItem["origin"],
  extra: { itemLevel?: number; icon?: string } = {},
): CatalogItem {
  const stats: Record<string, number> = {};
  for (const s of p.stats ?? []) {
    if (s?.is_negated) continue;
    const t = normalizeStatType(s?.type?.type ?? "");
    if (!t || typeof s.value !== "number") continue;
    stats[t] = (stats[t] ?? 0) + s.value;
  }
  // Bonus armor beyond the base value is rare in Classic; ignore base armor in scoring (it's in `armor`).

  const spells: L10n[] = (p.spells ?? [])
    .map((s: Json) => l10n(s?.description))
    .filter((s: L10n) => s.en);
  const parsed = parseEquipText(spells.map((s) => s.en));
  const parsedStats: string[] = [];
  for (const [k, v] of Object.entries(parsed)) {
    if (stats[k] === undefined) {
      stats[k] = v;
      parsedStats.push(k);
    }
  }

  let weapon: CatalogItem["weapon"];
  if (p.weapon) {
    const speed = (p.weapon.attack_speed?.value ?? 0) / 1000;
    const min = p.weapon.damage?.min_value ?? 0;
    const max = p.weapon.damage?.max_value ?? 0;
    const dps = p.weapon.dps?.value ?? (speed > 0 ? (min + max) / 2 / speed : 0);
    weapon = { min, max, speed, dps: Math.round(dps * 10) / 10 };
  }

  const classes: number[] | undefined = p.requirements?.playable_classes?.links
    ?.map((c: Json) => c?.id)
    .filter((x: unknown) => typeof x === "number");

  const item: CatalogItem = {
    id: p.item?.id ?? p.id,
    name: l10n(p.name),
    quality: (p.quality?.type ?? "COMMON") as Quality,
    inventoryType: p.inventory_type?.type ?? "NON_EQUIP",
    itemClass: p.item_class?.id ?? 0,
    itemSubclass: p.item_subclass?.id ?? 0,
    subclassName: l10n(p.item_subclass?.name),
    stats,
    origin,
    updatedAt: new Date().toISOString(),
  };
  if (extra.itemLevel) item.itemLevel = extra.itemLevel;
  if (p.requirements?.level?.value) item.requiredLevel = p.requirements.level.value;
  if (p.armor?.value) item.armor = p.armor.value;
  if (parsedStats.length) item.parsedStats = parsedStats;
  if (weapon) item.weapon = weapon;
  if (spells.length) item.spells = spells;
  if (classes?.length) item.classes = classes;
  if (p.unique_equipped) item.uniqueEquipped = true;
  if (p.limit_category) item.limitCategory = l10n(p.limit_category).en;
  if (extra.icon) item.icon = extra.icon;
  return item;
}

// ---- Spell power on weapons ------------------------------------------------------------------------

const CASTER_SIGN = /^(INTELLECT|SPIRIT|MANA_REGENERATION|SPELL_PENETRATION|SPELL_DAMAGE_VS_)/;

/**
 * Blizzard's answers leave out the spell power of melee weapons and staves (seen on every one of them, Dec 2026).
 * The in-game export has it; without the export, a weapon made for casters is marked `spellPowerUnknown`.
 */
export function completeWorn(item: CatalogItem, exported: CatalogItem | undefined): CatalogItem {
  const { spellPowerUnknown, ...known } = item;
  void spellPowerUnknown;
  const stats = Object.keys(item.stats).map(bareStat);
  if (exported) {
    const missing = Object.entries(exported.stats).filter(([stat]) => isSpellBonus(stat) && !stats.includes(bareStat(stat)));
    return {
      ...known, stats: { ...item.stats, ...Object.fromEntries(missing) },
      ...(item.itemLevel ?? exported.itemLevel ? { itemLevel: item.itemLevel ?? exported.itemLevel } : {}),
      ...(item.classes ?? exported.classes ? { classes: item.classes ?? exported.classes } : {}),
    };
  }
  const casterWeapon = item.itemClass === 2 && slotGroupOf(item.inventoryType) === "weapons"
    && stats.some((s) => CASTER_SIGN.test(s)) && !stats.some((s) => isFighterStat(s) || isSpellBonus(s));
  return casterWeapon ? { ...known, spellPowerUnknown: true } : known;
}

/**
 * Merge a fresh record into an existing one. Keeps fields the new payload lacks
 * (item level and icon come from separate calls, sources from config).
 */
export function mergeItem(old: CatalogItem | undefined, fresh: CatalogItem): CatalogItem {
  if (!old) return fresh;
  return {
    ...old,
    ...fresh,
    itemLevel: fresh.itemLevel ?? old.itemLevel,
    icon: fresh.icon ?? old.icon,
    sources: old.sources,
    statsUnknown: fresh.statsUnknown,
    // An equipment payload is the most reliable source of stats; don't let a manual entry override it
    origin: fresh.origin,
  };
}
