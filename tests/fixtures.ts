/** A tiny made-up guild for the tests (never real players). */
import type { BuildInput } from "../sync/build.js";
import type { CatalogItem, EquipSlot, RaiderInput, WeightsFile } from "../shared/types.js";

const l = (s: string) => ({ en: s, fr: s });
export const NOW = "2026-12-22T12:00:00.000Z";
export const daysAgo = (n: number) => new Date(Date.parse(NOW) - n * 86400_000).toISOString();

/** Armor subclasses: cloth 1, leather 2, mail 3, plate 4. */
export function item(id: number, inventoryType: string, extra: Partial<CatalogItem> = {}): CatalogItem {
  return {
    id, name: l(`Item ${id}`), quality: "EPIC", inventoryType, itemClass: 4, itemSubclass: 0, subclassName: l(""),
    stats: {}, itemLevel: 60, origin: "equipment", updatedAt: NOW, ...extra,
  };
}

export function raider(id: number, classId: number, gear: Partial<Record<EquipSlot, number>>, extra: Partial<RaiderInput> = {}): RaiderInput {
  return {
    id, slug: `test-${id}`, name: `Test${id}`, surname: "Fixture", level: 60, rank: 3, classId, talentPoints: [],
    talents: { found: false, names: [], hit: { any: 0, spell: 0, physical: 0 } },
    gear: Object.entries(gear).map(([slot, itemId]) => ({ slot: slot as EquipSlot, itemId })),
    updatedAt: NOW, stale: false, ...extra,
  };
}

/** One point of strength or intellect = one point of score. */
export const WEIGHTS: WeightsFile = {
  provisional: false,
  specs: {
    "warrior-arms": { classId: 1, name: l("Arms"), role: "dps", weights: { STRENGTH: 1 } },
    "mage-fire": { classId: 8, name: l("Fire"), role: "dps", weights: { INTELLECT: 1 } },
  },
};

export function input(extra: Partial<BuildInput> = {}): BuildInput {
  return {
    now: NOW, raiders: [], catalog: new Map(), loot: { raids: [], tokens: {}, items: {} }, sources: {}, guides: {},
    weights: WEIGHTS, bonus: {}, topGear: { specs: {}, items: {} }, history: null, specOverrides: {}, ...extra,
  };
}

export const catalog = (...items: CatalogItem[]) => new Map(items.map((i) => [i.id, i]));
export const boss = (id: string, items: number[]) => ({ id: "raid", name: l("Raid"), size: 20, bosses: [{ id, name: l(id), items }] });
