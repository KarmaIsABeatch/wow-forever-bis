/**
 * BiS lists from guides: config/bis/<spec>.json, copied by hand from the Icy Veins WoW Forever pages.
 * They decide each spec's BiS (see computeBis); items no other source knows get a name-only stub.
 */
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { stubFromGuide } from "./catalog.js";
import { brokenLine } from "./json.js";
import { SLOT_GROUPS } from "../shared/gamedata.js";
import type { CuratedBis } from "./upgrades.js";
import type { BisSource, CatalogItem, L10n, SlotGroup } from "../shared/types.js";

export interface Guide {
  /** File name in config/bis, for messages. */
  file: string;
  spec?: string;
  source?: BisSource;
  /** Name of the main list when the guide has several, e.g. "Balanced". */
  name?: L10n;
  /** The main list: the one that decides the spec's BiS. */
  slots: CuratedBis;
  /** Other raid lists of the same guide, e.g. "Threat": shown on the BiS page only. */
  otherLists?: { name: L10n; slots: CuratedBis }[];
  /** Item ID -> English name, shown until the game data knows the item. */
  names?: Record<string, string>;
}

/** Keeps the slots and item numbers that exist, and says what it leaves out. */
function readSlots(file: string, slots: Record<string, unknown> | undefined, errors: string[]): CuratedBis {
  const out: CuratedBis = {};
  for (const [slot, ids] of Object.entries(slots ?? {})) {
    if (!SLOT_GROUPS.includes(slot as SlotGroup)) {
      errors.push(`config/bis/${file}: "${slot}" is not a slot, so its items are left out (slots: ${SLOT_GROUPS.join(", ")})`);
      continue;
    }
    const list = [ids].flat();
    const good = list.filter((id): id is number => Number.isInteger(id) && (id as number) > 0);
    for (const id of list) if (!good.includes(id as number)) errors.push(`config/bis/${file}: ${slot}: ${JSON.stringify(id)} is not an item number`);
    out[slot as SlotGroup] = good;
  }
  return out;
}

/** Reads every config/bis/*.json except the _example, keyed by spec. `specs`: the ones that exist. */
export async function readGuides(dir: string, errors: string[], specs?: string[]): Promise<Record<string, Guide>> {
  const guides: Record<string, Guide> = {};
  for (const f of (await readdir(dir).catch(() => [] as string[])).sort()) {
    if (!f.endsWith(".json") || f.startsWith("_")) continue;
    const text = await readFile(path.join(dir, f), "utf8");
    const line = brokenLine(text);
    if (line) {
      errors.push(`config/bis/${f} could not be read: look at line ${line} (a comma, a quote or a bracket is missing)`);
      continue;
    }
    const g = JSON.parse(text) as Omit<Guide, "file">;
    const spec = g.spec ?? f.replace(/\.json$/, "");
    if (specs && !specs.includes(spec)) {
      errors.push(`config/bis/${f}: there is no spec "${spec}", so the file is not used`);
      continue;
    }
    guides[spec] = {
      ...g, file: f, slots: readSlots(f, g.slots, errors),
      ...(g.otherLists ? { otherLists: g.otherLists.map((l) => ({ ...l, slots: readSlots(f, l.slots, errors) })) } : {}),
    };
  }
  return guides;
}

const MAIN_LIST: L10n = { en: "Full raid", fr: "Raid complet" };

/** The guide's lists, the main one first. */
export function allLists(g: Guide): { name: L10n; slots: CuratedBis }[] {
  return [{ name: g.name ?? MAIN_LIST, slots: g.slots }, ...(g.otherLists ?? [])];
}

/** Every item ID of a guide, other lists included. */
export function guideItemIds(g: Guide | undefined): Set<number> {
  return new Set(g ? allLists(g).flatMap((l) => Object.values(l.slots).flatMap((ids) => ids ?? [])) : []);
}

const norm = (n: string) => n.toLowerCase().replace(/[\u2018\u2019`]/g, "'").replace(/\s+/g, " ").trim();

/**
 * Name-only catalog records for list items nobody knows yet (AtlasLoot stubs are kept: they know the
 * armor type). Also reports IDs whose name in the game differs from the list's: usually a wrong ID.
 */
export function addGuideStubs(guides: Record<string, Guide>, catalog: Map<number, CatalogItem>, errors: string[]): void {
  for (const g of Object.values(guides)) {
    for (const [group, ids] of allLists(g).flatMap((l) => Object.entries(l.slots)) as [SlotGroup, number[] | undefined][]) {
      (ids ?? []).forEach((id, index) => {
        const name = g.names?.[String(id)];
        const known = catalog.get(id);
        if (known && known.origin !== "guide") {
          if (name && known.origin !== "atlasloot" && norm(known.name.en) !== norm(name)) {
            errors.push(`config/bis/${g.file}: item ${id} is "${known.name.en}" in the game, the list says "${name}"`);
          }
          return;
        }
        if (!name) {
          if (!known) errors.push(`config/bis/${g.file}: item ${id} is unknown; add its name under "names" to show it`);
          return;
        }
        catalog.set(id, { ...stubFromGuide(id, name, group, index, (ids ?? []).length), icon: known?.icon });
      });
    }
  }
}
