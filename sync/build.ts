/**
 * Turns what the sync knows (raiders' gear, item catalog, config) into the files the website reads.
 * Pure: no API, no disk, no clock. `npm run rebuild` runs it on the cached data alone.
 *
 *   each raider -> spec, weights, caps -> BiS (the guide's list first) -> wishlist
 *   each item   -> who wants it (demand), who wears it, where it comes from
 */
import { effectLines } from "./catalog.js";
import { addDay, updateHistory, type History } from "./history.js";
import { allLists, guideItemIds, type Guide } from "./guides.js";
import { capsFor, chooseSpec, wearsOtherSpec, weightsFor } from "./specs.js";
import { popularItems, type TopGearCache } from "./top-gear.js";
import { byPriority, computeBis, computeWishlist, makeScorer, weightOf, worthOf, type BonusTable, type CharContext, type CuratedBis, type Scorer } from "./upgrades.js";
import { WCL_SITE } from "./wcl.js";
import { slotGroupOf } from "../shared/gamedata.js";
import type { LootConfig } from "./atlasloot.js";
import type {
  BisFile, Candidate, CatalogItem, CharacterData, DemandFile, EquipSlot, Item, ItemSource, LootRaid, NewsFile, NewsItem,
  RaiderInput, RosterEntry, SlotGroup, TopGearFile, WeightsFile,
} from "../shared/types.js";

export interface BuildInput {
  /** ISO time of this run. */
  now: string;
  raiders: RaiderInput[];
  catalog: Map<number, CatalogItem>;
  /** The raids' loot, its tokens complete (see completeTokens). */
  loot: LootConfig;
  /** config/item-sources.json: where items no boss drops come from. */
  sources: Record<string, ItemSource>;
  guides: Record<string, Guide>;
  weights: WeightsFile;
  bonus: BonusTable;
  topGear: TopGearCache;
  history: History | null;
  /** Raider slug -> spec key, set by the officers. */
  specOverrides: Record<string, string>;
}

export interface BuildOutput {
  characters: CharacterData[];
  roster: RosterEntry[];
  items: Record<string, Item>;
  loot: LootRaid[];
  demand: DemandFile;
  bis: BisFile;
  topGear: TopGearFile;
  news: NewsFile;
  history: History;
  unweightedStats: string[];
  /** What an officer should look at. Never names a player. */
  notes: string[];
}

/** "Recently received" on the site. */
const RECENT_DAYS = 14;
const NEWS_KEPT = 60;
/** Items under these shares of a spec's top players are left out. */
const TOP_MIN_PLAYERS = 2;
const TOP_MIN_SHARE = 0.05;
const TOP_PER_SLOT = 5;

const round1 = (n: number) => Math.round(n * 10) / 10;

export function buildSite(input: BuildInput): BuildOutput {
  const { now, catalog, guides, weights } = input;
  const item = (id: number) => catalog.get(id);
  const { tokens } = input.loot;
  const loot: LootRaid[] = input.loot.raids.map((r) => ({
    ...r,
    bosses: r.bosses.map((b) => ({ ...b, items: b.items.map((id) => ({ itemId: id, ...(tokens[id] ? { tokenFor: tokens[id] } : {}) })) })),
  }));
  const history = updateHistory(input.history, input.raiders, now);
  const topGear = topGearFile(input);

  // Everything we can score: gear with known stats (tokens are not worn)
  const pool = [...catalog.values()].filter((i) => slotGroupOf(i.inventoryType) && !tokens[i.id] && !i.statsUnknown);

  // ---- Raiders ------------------------------------------------------------
  const computed = [...input.raiders].sort((a, b) => a.id - b.id).map((r) => computeRaider(r, input, pool));
  const characters = computed.map((c) => c.character);

  // ---- Who wants what -------------------------------------------------------
  const wanted = new Set<number>(loot.flatMap((r) => r.bosses.flatMap((b) => b.items.map((e) => e.itemId))));
  for (const g of Object.values(guides)) for (const id of guideItemIds(g)) wanted.add(id);
  for (const c of characters) for (const w of c.wishlist) wanted.add(w.itemId);
  const demand: DemandFile = {};
  /** An empty slot comes before everything, an item whose level nobody knows after. */
  const wornLevel = (w: Candidate) => (w.replaces.length ? Math.min(...w.replaces.map((id) => item(id)?.itemLevel ?? 999)) : 0);
  for (const id of wanted) {
    const want: Candidate[] = [];
    for (const c of computed) {
      const options = tokens[id] ? (tokens[id][c.character.classId] ?? []) : [id];
      const best = bestOption(c, options.map(item).filter((x): x is CatalogItem => !!x));
      if (best) want.push(tokens[id] ? { ...best.candidate, piece: best.id } : best.candidate);
    }
    // Equal, or a gain nobody can tell: who wears the lowest item level there first
    if (want.length) demand[id] = { want: want.sort((a, b) => byPriority(a, b) || wornLevel(a) - wornLevel(b) || a.c - b.c), worn: [] };
  }
  for (const c of characters) {
    for (const g of c.gear) {
      const entries = [g.itemId, ...Object.keys(tokens).filter((t) => tokens[t][c.classId]?.includes(g.itemId)).map(Number)];
      for (const id of entries) {
        const worn = (demand[id] ??= { want: [], worn: [] }).worn;
        if (!worn.includes(c.id)) worn.push(c.id);
      }
    }
  }

  // ---- BiS lists --------------------------------------------------------------
  const bis: BisFile = {};
  for (const [key, spec] of Object.entries(weights.specs)) {
    const g = guides[key];
    bis[key] = {
      classId: spec.classId, name: spec.name, role: spec.role ?? "dps", ...(g?.source ? { source: g.source } : {}),
      lists: g ? allLists(g).map((l) => ({ name: l.name, slots: listSlots(l.slots) })) : [],
    };
  }

  // ---- News ---------------------------------------------------------------------
  const news: NewsItem[] = [];
  for (const c of characters) {
    const bisIds = new Set(c.bis.map((b) => b.itemId));
    for (const [id, at] of Object.entries(history.gear[c.id] ?? {})) {
      const it = item(Number(id));
      if (!at || !it) continue;
      const isBis = bisIds.has(it.id);
      if (isBis || it.quality === "EPIC" || it.quality === "LEGENDARY") news.push({ c: c.id, item: it.id, at, bis: isBis });
    }
  }
  news.sort((a, b) => b.at.localeCompare(a.at) || Number(b.bis) - Number(a.bis) || a.c - b.c);
  const recentSince = Date.parse(now) - RECENT_DAYS * 86400_000;
  const recent = (c: number) => news.filter((n) => n.c === c && Date.parse(n.at) >= recentSince).length;

  // ---- Roster and progress ------------------------------------------------------
  const roster: RosterEntry[] = characters.map((c) => {
    const slots = c.bis.filter((b) => b.itemId !== null);
    return {
      id: c.id, name: c.name, surname: c.surname, classId: c.classId, specKey: c.specKey, role: weights.specs[c.specKey]?.role ?? "dps", rank: c.rank,
      ilvl: c.ilvl, bisWorn: slots.filter((b) => b.worn).length, bisTotal: slots.length, next: c.wishlist.slice(0, 3).map((w) => w.itemId),
      recent: recent(c.id), updatedAt: c.updatedAt, stale: c.stale, ...(c.avatar ? { avatar: c.avatar } : {}),
    };
  });
  const levels = roster.map((r) => r.ilvl).filter((x): x is number => x !== null);
  history.days = addDay(history.days, {
    d: now.slice(0, 10), ilvl: levels.length ? round1(levels.reduce((a, b) => a + b, 0) / levels.length) : null,
    bis: roster.reduce((n, r) => n + r.bisWorn, 0), total: roster.reduce((n, r) => n + r.bisTotal, 0), raiders: roster.length,
  });

  // ---- Items: only those a page can show ------------------------------------------
  const used = new Set<number>(Object.keys(demand).map(Number));
  for (const c of characters) {
    for (const g of c.gear) used.add(g.itemId);
    for (const b of c.bis) if (b.itemId !== null) used.add(b.itemId);
  }
  for (const r of loot) for (const b of r.bosses) for (const e of b.items) {
    used.add(e.itemId);
    for (const ids of Object.values(e.tokenFor ?? {})) for (const id of ids) used.add(id);
  }
  for (const g of Object.values(guides)) for (const id of guideItemIds(g)) used.add(id);
  for (const id of topGearIds(topGear)) used.add(id);
  for (const n of news) used.add(n.item);
  const sources = sourcesByItem(loot, input.sources);
  const items: Record<string, Item> = {};
  for (const id of [...used].sort((a, b) => a - b)) {
    const it = item(id);
    if (!it) continue;
    const { origin, updatedAt, parsedStats, spells, ...pub } = it;
    void origin, updatedAt, parsedStats, spells;
    const effects = effectLines(it);
    items[id] = { ...pub, ...(effects.length ? { spells: effects } : {}), sources: sources.get(id) };
  }

  const tables = Object.values(weights.specs).flatMap((s) => [s.weights, ...Object.values(s.talentWeights ?? {})]);
  const unweightedStats = [...new Set(pool.flatMap((i) => Object.keys(i.stats)))].filter((st) => !tables.some((w) => weightOf(w, st))).sort();

  // ---- For the officers -------------------------------------------------------------
  const forced = Object.keys(input.specOverrides);
  const strangers = forced.filter((slug) => !characters.some((c) => c.slug === slug)).length;
  const notes = [
    ...characters.filter((c) => c.otherSpecGear).map((c) =>
      `Character ${c.id} wears the gear of another spec than their talents: their gains aren't shown. If they play another spec, set it in config/guild.json (specOverrides)`),
    ...characters.filter((c) => forced.includes(c.slug) && c.specSource !== "override").map((c) =>
      `config/guild.json: specOverrides gives character ${c.id} the spec "${input.specOverrides[c.slug]}", which their class doesn't have`),
    ...(strangers ? [`config/guild.json: ${strangers} name${strangers > 1 ? "s" : ""} in specOverrides ${strangers > 1 ? "are" : "is"} not one of the raiders`] : []),
  ];

  return {
    characters, roster, items, loot, demand, bis, topGear, history, unweightedStats, notes,
    news: { since: history.since, items: news.slice(0, NEWS_KEPT), days: history.days },
  };
}

// ---- One raider -------------------------------------------------------------------

interface Computed {
  character: CharacterData;
  ctx: CharContext;
  score: Scorer;
  /** A score difference as a share of everything they wear, in %; null when it means nothing. */
  share: (gain: number) => number | null;
  missingBis: Set<number>;
}

function computeRaider(r: RaiderInput, input: BuildInput, pool: CatalogItem[]): Computed {
  const { catalog, guides, topGear } = input;
  const specs = input.weights.specs;
  const equipped: Partial<Record<EquipSlot, CatalogItem>> = {};
  for (const g of r.gear) {
    const it = catalog.get(g.itemId);
    if (it) equipped[g.slot] = it;
  }
  const top = [...r.talentPoints].sort((a, b) => b.points - a.points)[0];
  const { specKey, source: specSource } = chooseSpec({
    specs, classId: r.classId, override: input.specOverrides[r.slug], topTree: top && top.points > 0 ? top.name.en : undefined, equipped,
  });
  const spec = specs[specKey];
  const { weights, applied } = weightsFor(spec, r.talents);
  const caps = capsFor(spec, weights, equipped, r.talents);
  const guide = guides[specKey];
  const ctx: CharContext = {
    classId: r.classId, level: r.level, specKey, weights, bonus: input.bonus, equipped, caps: caps.states, shield: !!spec?.shield,
    // The guide's items, and what top players wear, are fine whatever their armor type
    provenOk: new Set([...guideItemIds(guide), ...popularItems(topGear.specs[specKey], 0.1)]),
  };
  const score = makeScorer(ctx);
  const total = (Object.entries(equipped) as [EquipSlot, CatalogItem][]).reduce((n, [slot, it]) => n + score(it, slot === "off_hand"), 0);
  const otherSpecGear = wearsOtherSpec(weights, equipped);
  const share = (gain: number) => (total > 0 && !otherSpecGear ? round1((gain / total) * 100) : null);
  const lookup = (id: number) => catalog.get(id);
  const bis = computeBis(ctx, pool, guide?.slots, score, lookup);
  ctx.keep = new Set(bis.filter((b) => b.worn).map((b) => b.itemId!));
  const levels = Object.values(equipped).map((i) => i?.itemLevel).filter((x): x is number => !!x);
  const character: CharacterData = {
    id: r.id, slug: r.slug, name: r.name, surname: r.surname, level: r.level, rank: r.rank, classId: r.classId,
    specKey, specSource, talentPoints: r.talentPoints,
    ...(caps.status.length ? { caps: caps.status } : {}),
    ...(applied.length ? { talentAdjust: applied } : {}),
    ...(r.avatar ? { avatar: r.avatar } : {}),
    gear: r.gear, bis, ...(otherSpecGear ? { otherSpecGear } : {}), ilvl: levels.length ? round1(levels.reduce((a, b) => a + b, 0) / levels.length) : null,
    wishlist: computeWishlist(ctx, pool, bis, lookup, share, undefined, score),
    updatedAt: r.updatedAt, stale: r.stale,
  };
  const missingBis = new Set(bis.filter((b) => !b.worn && b.itemId !== null).map((b) => b.itemId!));
  return { character, ctx, score, share, missingBis };
}

/** The best of several items for one raider (a token's pieces, or the item alone); null when none helps. */
function bestOption(c: Computed, options: CatalogItem[]): { id: number; candidate: Candidate } | null {
  const found = options.flatMap((it) => {
    const bis = c.missingBis.has(it.id);
    const w = worthOf(c.ctx, it, bis, c.share, c.score);
    return w ? [{ id: it.id, candidate: { c: c.character.id, gain: w.gain, bis, replaces: w.replaces } }] : [];
  });
  return found.sort((a, b) => byPriority(a.candidate, b.candidate))[0] ?? null;
}

// ---- Helpers ----------------------------------------------------------------------

/** A guide's slot groups as equipment slots: finger -> finger_1 and finger_2, weapons -> main and off hand. */
function listSlots(slots: CuratedBis): { slot: EquipSlot; itemId: number }[] {
  return (Object.entries(slots) as [SlotGroup, number[]][]).flatMap(([group, ids]) =>
    ids.map((itemId, i) => ({
      slot: (group === "finger" || group === "trinket" ? `${group}_${i + 1}` : group === "weapons" ? (i ? "off_hand" : "main_hand") : group) as EquipSlot, itemId,
    })));
}

function sourcesByItem(loot: LootRaid[], config: Record<string, ItemSource>): Map<number, ItemSource[]> {
  const out = new Map<number, ItemSource[]>();
  const add = (id: number, s: ItemSource) => out.set(id, [...(out.get(id) ?? []), s]);
  for (const r of loot) for (const b of r.bosses) for (const e of b.items) {
    const s: ItemSource = { type: "raid", raid: r.id, boss: b.id };
    add(e.itemId, s);
    for (const id of new Set(Object.values(e.tokenFor ?? {}).flat())) add(id, s);
  }
  for (const [id, s] of Object.entries(config)) add(Number(id), s);
  return out;
}

/** Per slot, the items enough of a spec's top players wear. */
export function topGearFile({ topGear, weights, now }: Pick<BuildInput, "topGear" | "weights" | "now">): TopGearFile {
  const out: TopGearFile = { generatedAt: now, source: { name: "Warcraft Logs", url: WCL_SITE }, specs: {} };
  for (const [key, spec] of Object.entries(topGear.specs)) {
    if (!weights.specs[key] || !spec.players) continue;
    const slots: typeof spec.slots = {};
    for (const [g, list] of Object.entries(spec.slots) as [SlotGroup, { id: number; n: number }[]][]) {
      const keep = list.filter((e) => e.n >= TOP_MIN_PLAYERS && e.n / spec.players >= TOP_MIN_SHARE).slice(0, TOP_PER_SLOT);
      if (keep.length) slots[g] = keep;
    }
    out.specs[key] = { ...spec, slots };
  }
  return out;
}

export function topGearIds(file: TopGearFile): Set<number> {
  return new Set(Object.values(file.specs).flatMap((s) => Object.values(s.slots).flatMap((list) => (list ?? []).map((e) => e.id))));
}
