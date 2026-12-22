/**
 * Items Blizzard doesn't describe (most new Forever loot, until someone wears it): the officers' own
 * entries, else a name and a slot from Warcraft Logs, AtlasLoot or the guides. Those can be shown, not scored.
 */
import type { LootConfig } from "./atlasloot.js";
import { stubFromAtlasLoot } from "./catalog.js";
import { addGuideStubs, type Guide } from "./guides.js";
import { stubFromLogs, type TopGearCache } from "./top-gear.js";
import type { CatalogItem } from "../shared/types.js";

export interface StubSources {
  /** config/item-bonus.json */
  manualItems: Partial<CatalogItem>[];
  loot: LootConfig;
  topGear: TopGearCache;
  /** Items to take from the logs: the cache holds everything top players wear, most of it is of no use here. */
  fromLogs: Set<number>;
  guides: Record<string, Guide>;
}

const isStub = (i: CatalogItem) => ["atlasloot", "guide", "logs"].includes(i.origin);

export function addStubs(catalog: Map<number, CatalogItem>, from: StubSources, now: string, errors: string[]): void {
  for (const [key, info] of Object.entries(from.topGear.items)) {
    const id = Number(key);
    const known = catalog.get(id);
    if (known) known.itemLevel ??= info.itemLevel;
    else if (from.fromLogs.has(id)) catalog.set(id, stubFromLogs(id, info));
  }
  for (const m of from.manualItems) {
    const known = m.id ? catalog.get(m.id) : undefined;
    if (!m.id || (known && known.origin !== "manual" && !isStub(known))) continue;
    catalog.set(m.id, {
      name: known?.name ?? { en: String(m.id), fr: String(m.id) }, quality: "EPIC", inventoryType: "NON_EQUIP", itemClass: 4, itemSubclass: 0,
      subclassName: { en: "", fr: "" }, stats: {}, ...(known?.icon ? { icon: known.icon } : {}), ...m, id: m.id, origin: "manual", updatedAt: now,
    } as CatalogItem);
  }
  for (const [key, info] of Object.entries(from.loot.items ?? {})) {
    const id = Number(key);
    const known = catalog.get(id);
    if (known && !isStub(known)) continue;
    const stub = stubFromAtlasLoot(id, info);
    if (stub) catalog.set(id, { ...stub, icon: known?.icon, ...(known?.itemLevel ? { itemLevel: known.itemLevel } : {}) });
  }
  addGuideStubs(from.guides, catalog, errors);
}
