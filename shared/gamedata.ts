/**
 * Static game rules (level-60 Classic-style) used to decide who can equip what.
 * WoW Forever may change some of these: adjust here if needed.
 */
import type { CapGroup, EquipSlot, L10n, SlotGroup } from "./types.js";

/** The nine classes, by Blizzard id. Their colours are in shared/colors.ts. */
export const CLASSES: Record<number, { slug: string; name: L10n }> = {
  1: { slug: "warrior", name: { en: "Warrior", fr: "Guerrier" } },
  2: { slug: "paladin", name: { en: "Paladin", fr: "Paladin" } },
  3: { slug: "hunter", name: { en: "Hunter", fr: "Chasseur" } },
  4: { slug: "rogue", name: { en: "Rogue", fr: "Voleur" } },
  5: { slug: "priest", name: { en: "Priest", fr: "Prêtre" } },
  7: { slug: "shaman", name: { en: "Shaman", fr: "Chaman" } },
  8: { slug: "mage", name: { en: "Mage", fr: "Mage" } },
  9: { slug: "warlock", name: { en: "Warlock", fr: "Démoniste" } },
  11: { slug: "druid", name: { en: "Druid", fr: "Druide" } },
};

// Armor subclasses (item class 4)
const CLOTH = 1, LEATHER = 2, MAIL = 3, PLATE = 4, SHIELD = 6, LIBRAM = 7, IDOL = 8, TOTEM = 9;
// Weapon subclasses (item class 2)
const AXE1 = 0, AXE2 = 1, BOW = 2, GUN = 3, MACE1 = 4, MACE2 = 5, POLEARM = 6, SWORD1 = 7, SWORD2 = 8,
  STAFF = 10, FIST = 13, DAGGER = 15, THROWN = 16, CROSSBOW = 18, WAND = 19;

interface Proficiency {
  armor: number[];
  weapons: number[];
  dualWield: boolean;
}

export const PROFICIENCY: Record<number, Proficiency> = {
  1: { armor: [CLOTH, LEATHER, MAIL, PLATE, SHIELD], weapons: [AXE1, AXE2, BOW, GUN, MACE1, MACE2, POLEARM, SWORD1, SWORD2, STAFF, FIST, DAGGER, THROWN, CROSSBOW], dualWield: true },
  2: { armor: [CLOTH, LEATHER, MAIL, PLATE, SHIELD, LIBRAM], weapons: [AXE1, AXE2, MACE1, MACE2, POLEARM, SWORD1, SWORD2], dualWield: false },
  // Hunters can equip thrown weapons but their shots need a bow, gun or crossbow: leave thrown out
  3: { armor: [CLOTH, LEATHER, MAIL], weapons: [AXE1, AXE2, BOW, GUN, POLEARM, SWORD1, SWORD2, STAFF, FIST, DAGGER, CROSSBOW], dualWield: true },
  // Not as in 2004: rogues wear axes and druids polearms (guides, top players and our own raiders)
  4: { armor: [CLOTH, LEATHER], weapons: [AXE1, BOW, GUN, MACE1, SWORD1, FIST, DAGGER, THROWN, CROSSBOW], dualWield: true },
  5: { armor: [CLOTH], weapons: [MACE1, STAFF, DAGGER, WAND], dualWield: false },
  7: { armor: [CLOTH, LEATHER, MAIL, SHIELD, TOTEM], weapons: [AXE1, AXE2, MACE1, MACE2, STAFF, FIST, DAGGER], dualWield: false },
  8: { armor: [CLOTH], weapons: [SWORD1, STAFF, DAGGER, WAND], dualWield: false },
  9: { armor: [CLOTH], weapons: [SWORD1, STAFF, DAGGER, WAND], dualWield: false },
  11: { armor: [CLOTH, LEATHER, IDOL], weapons: [MACE1, MACE2, POLEARM, STAFF, FIST, DAGGER], dualWield: false },
};

/** Which slot group an inventory type goes into. Items with no group (shirt, tabard, bags) are ignored. */
export function slotGroupOf(inventoryType: string): SlotGroup | null {
  switch (inventoryType) {
    case "HEAD": return "head";
    case "NECK": return "neck";
    case "SHOULDER": return "shoulder";
    case "CLOAK": return "back";
    case "CHEST": case "ROBE": return "chest";
    case "WRIST": return "wrist";
    case "HAND": return "hands";
    case "WAIST": return "waist";
    case "LEGS": return "legs";
    case "FEET": return "feet";
    case "FINGER": return "finger";
    case "TRINKET": return "trinket";
    case "WEAPON": case "TWOHWEAPON": case "WEAPONMAINHAND": case "WEAPONOFFHAND":
    case "SHIELD": case "HOLDABLE":
      return "weapons";
    case "RANGED": case "RANGEDRIGHT": case "THROWN": case "RELIC":
      return "ranged";
    default: return null;
  }
}

/** Slot group of a concrete equipment slot. */
export function groupOfSlot(slot: EquipSlot): SlotGroup {
  if (slot === "finger_1" || slot === "finger_2") return "finger";
  if (slot === "trinket_1" || slot === "trinket_2") return "trinket";
  if (slot === "main_hand" || slot === "off_hand") return "weapons";
  return slot;
}

/** Equipment payload slot type (e.g. "FINGER_1") -> our EquipSlot. */
export function equipSlotOf(slotType: string): EquipSlot | null {
  const s = slotType.toLowerCase();
  const map: Record<string, EquipSlot> = {
    head: "head", neck: "neck", shoulder: "shoulder", back: "back", chest: "chest", wrist: "wrist",
    hands: "hands", waist: "waist", legs: "legs", feet: "feet", finger_1: "finger_1", finger_2: "finger_2",
    trinket_1: "trinket_1", trinket_2: "trinket_2", main_hand: "main_hand", off_hand: "off_hand", ranged: "ranged",
  };
  return map[s] ?? null;
}

export const EQUIP_SLOTS: EquipSlot[] = [
  "head", "neck", "shoulder", "back", "chest", "wrist", "hands", "waist", "legs", "feet",
  "finger_1", "finger_2", "trinket_1", "trinket_2", "main_hand", "off_hand", "ranged",
];

export const SLOT_GROUPS: SlotGroup[] = [
  "head", "neck", "shoulder", "back", "chest", "wrist", "hands", "waist", "legs", "feet",
  "finger", "trinket", "weapons", "ranged",
];

export function canEquip(
  classId: number,
  item: { itemClass: number; itemSubclass: number; inventoryType: string; classes?: number[] },
): boolean {
  if (item.classes && item.classes.length && !item.classes.includes(classId)) return false;
  const p = PROFICIENCY[classId];
  if (!p) return true;
  if (item.itemClass === 4) {
    if (item.itemSubclass === 0) return true; // rings, necks, trinkets, cloaks, held in off-hand
    // Cloaks are cloth but everyone can wear them
    if (item.inventoryType === "CLOAK") return true;
    return p.armor.includes(item.itemSubclass);
  }
  if (item.itemClass === 2) {
    if (!p.weapons.includes(item.itemSubclass)) return false;
    if (item.inventoryType === "WEAPONOFFHAND" && !p.dualWield) return false;
    return true;
  }
  return true;
}

/**
 * Highest armor type the class wears at level 60 (cloth 1, leather 2, mail 3, plate 4).
 * Guilds give plate to plate wearers, so BiS lists and upgrades only use this type for armor pieces.
 */
export function primaryArmor(classId: number): number {
  return Math.max(0, ...(PROFICIENCY[classId]?.armor ?? []).filter((a) => a >= CLOTH && a <= PLATE));
}

/** False for a cloth/leather/mail/plate piece that is not the class's own armor type (cloaks are always fine). */
export function isPreferredArmor(classId: number, item: { itemClass: number; itemSubclass: number; inventoryType: string }): boolean {
  if (item.itemClass !== 4 || item.inventoryType === "CLOAK") return true;
  if (item.itemSubclass < CLOTH || item.itemSubclass > PLATE) return true;
  const primary = primaryArmor(classId);
  return !primary || item.itemSubclass === primary;
}

/** Stats that count toward each cap, with what one point is worth (in %, or defense skill for DEFENSE). */
export const CAP_STATS: Record<CapGroup, Record<string, number>> = {
  HIT: { HIT_RATING: 0.1, HIT_PCT: 1, SPELL_HIT_PCT: 1 },
  EXPERTISE: { EXPERTISE_RATING: 0.1 },
  DEFENSE: { DEFENSE_SKILL_RATING: 1, DEFENSE: 1 },
};

/** What a level-60 character has before gear and talents. */
export const CAP_BASE: Record<CapGroup, number> = { HIT: 0, EXPERTISE: 0, DEFENSE: 300 };

/** Old percent stats, read as rating points of the stat they map to (1% = 10 rating, 1% block = 5). */
export const STAT_ALIASES: Record<string, [stat: string, perPoint: number]> = {
  HIT_PCT: ["HIT_RATING", 10],
  SPELL_HIT_PCT: ["HIT_RATING", 10],
  CRIT_PCT: ["CRIT_RATING", 10],
  SPELL_CRIT_PCT: ["CRIT_RATING", 10],
  HASTE_PCT: ["HASTE_RATING", 10],
  DODGE_PCT: ["DODGE_RATING", 10],
  PARRY_PCT: ["PARRY_RATING", 10],
  BLOCK_PCT: ["BLOCK_RATING", 5],
  DEFENSE: ["DEFENSE_SKILL_RATING", 1],
};

export const isTwoHand = (t: string) => t === "TWOHWEAPON";
export const isMainHandCapable = (t: string) => t === "WEAPON" || t === "WEAPONMAINHAND" || t === "TWOHWEAPON";
export const isOffHandOnly = (t: string) => t === "WEAPONOFFHAND" || t === "SHIELD" || t === "HOLDABLE";
export const canDualWield = (classId: number) => PROFICIENCY[classId]?.dualWield ?? false;

// ---- Families of stats ("BONUS_STAT_X" is Blizzard's spelling of X) ---------------

export const bareStat = (stat: string) => stat.replace(/^BONUS_STAT_/, "");
const SPELL_BONUS = /^SPELL_(POWER|HEALING_DONE|DAMAGE_(DONE|FIRE|FROST|SHADOW|ARCANE|NATURE|HOLY))$/;
const FIGHTER_STAT = /^(STRENGTH|AGILITY|(RANGED_)?ATTACK_POWER|EXPERTISE_|DEFENSE_|DODGE_|PARRY_|BLOCK_|PHYSICAL_)|_SKILL$/;

/** Raises spells: spell power, healing, damage of a school. */
export const isSpellBonus = (stat: string) => SPELL_BONUS.test(bareStat(stat));
/** Only fighters and tanks look for it. */
export const isFighterStat = (stat: string) => FIGHTER_STAT.test(bareStat(stat));
