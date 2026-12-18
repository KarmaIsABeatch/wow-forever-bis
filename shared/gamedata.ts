/**
 * Static game rules (level-60 Classic-style) used to decide who can equip what.
 * WoW Forever may change some of these: adjust here if needed.
 */
import type { EquipSlot, SlotGroup } from "./types.js";

export const CLASSES: Record<number, { slug: string; color: string }> = {
  1: { slug: "warrior", color: "#C69B6D" },
  2: { slug: "paladin", color: "#F48CBA" },
  3: { slug: "hunter", color: "#AAD372" },
  4: { slug: "rogue", color: "#FFF468" },
  5: { slug: "priest", color: "#FFFFFF" },
  7: { slug: "shaman", color: "#0070DD" },
  8: { slug: "mage", color: "#3FC7EB" },
  9: { slug: "warlock", color: "#8788EE" },
  11: { slug: "druid", color: "#FF7C0A" },
};

export const QUALITY_COLORS: Record<string, string> = {
  POOR: "#9d9d9d",
  COMMON: "#ffffff",
  UNCOMMON: "#1eff00",
  RARE: "#0070dd",
  EPIC: "#a335ee",
  LEGENDARY: "#ff8000",
  ARTIFACT: "#e6cc80",
  HEIRLOOM: "#00ccff",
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
  4: { armor: [CLOTH, LEATHER], weapons: [BOW, GUN, MACE1, SWORD1, FIST, DAGGER, THROWN, CROSSBOW], dualWield: true },
  5: { armor: [CLOTH], weapons: [MACE1, STAFF, DAGGER, WAND], dualWield: false },
  7: { armor: [CLOTH, LEATHER, MAIL, SHIELD, TOTEM], weapons: [AXE1, AXE2, MACE1, MACE2, STAFF, FIST, DAGGER], dualWield: false },
  8: { armor: [CLOTH], weapons: [SWORD1, STAFF, DAGGER, WAND], dualWield: false },
  9: { armor: [CLOTH], weapons: [SWORD1, STAFF, DAGGER, WAND], dualWield: false },
  11: { armor: [CLOTH, LEATHER, IDOL], weapons: [MACE1, MACE2, STAFF, FIST, DAGGER], dualWield: false },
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

export const isTwoHand = (t: string) => t === "TWOHWEAPON";
export const isMainHandCapable = (t: string) => t === "WEAPON" || t === "WEAPONMAINHAND" || t === "TWOHWEAPON";
export const isOffHandOnly = (t: string) => t === "WEAPONOFFHAND" || t === "SHIELD" || t === "HOLDABLE";
export const canDualWield = (classId: number) => PROFICIENCY[classId]?.dualWield ?? false;
