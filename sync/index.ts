/**
 * Sync: Blizzard API -> item catalog -> upgrades -> static JSON for the website.
 *
 *   token -> guild roster -> each raider's profile, equipment, specializations, media
 *   -> item catalog (equipment payloads first, static item API when it answers, manual items)
 *   -> what each spec's top players wear (Warcraft Logs, optional, about once a day)
 *   -> BiS (guide lists in config/bis, else the stat score) / wishlist / loot rankings -> web/public/data/*.json
 *
 * Errors never wipe data: a character that fails keeps its last good file, marked stale.
 * Run: npm run sync   (needs BLIZZARD_CLIENT_ID / BLIZZARD_CLIENT_SECRET)
 */
import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { BlizzardClient } from "./blizzard.js";
import { WclClient, WCL_SITE } from "./wcl.js";
import { popularItems, refreshTopGear, stubFromLogs, type TopGearCache } from "./top-gear.js";
import { itemFromPayload, l10n, mergeItem, stubFromAtlasLoot } from "./catalog.js";
import { addGuideStubs, guideItemIds, readGuides } from "./guides.js";
import { readAddonExport, type AddonExport } from "./addon-import.js";
import type { LootConfig } from "./atlasloot.js";
import {
  bisCompletion, computeBis, computeWishlist, makeScorer, upgradeFor, weightOf,
  type BonusTable, type CharContext,
} from "./upgrades.js";
import { capsFor, chooseSpec, readTalents, weightsFor } from "./specs.js";
import { CLASSES, equipSlotOf, slotGroupOf } from "../shared/gamedata.js";
import type {
  CatalogItem, CharacterData, EquipSlot, EquippedItem, ItemSource, L10n, LootRaid, Meta,
  RosterEntry, TopGearFile, WeightsFile,
} from "../shared/types.js";

type Json = any; // Raw Blizzard payloads

const ROOT = path.resolve(import.meta.dirname, "..");
const OUT = path.join(ROOT, "web/public/data");
const CACHE = path.join(ROOT, "data");
const STATIC_RETRY_DAYS = 1; // re-ask Blizzard daily for items it didn't know

async function readJson<T>(file: string, fallback: T): Promise<T> {
  try {
    return JSON.parse(await readFile(file, "utf8")) as T;
  } catch {
    return fallback;
  }
}
async function writeJson(file: string, data: unknown) {
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, JSON.stringify(data, null, 1) + "\n");
}
const slugify = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/** Run tasks with limited parallelism (the client also throttles). */
async function pool<T, R>(items: T[], n: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) {
      const k = i++;
      out[k] = await fn(items[k]);
    }
  }));
  return out;
}

interface GuildConfig {
  region: string;
  guildName: string;
  guildSlug: string;
  raiderRanks: number[];
  minLevel: number;
  extraRaiders: string[];
  excludeRaiders: string[];
  specOverrides: Record<string, string>;
}

interface LootOverlay {
  raids: { id: string; name?: L10n; size?: number; bosses?: { id: string; name?: L10n; items?: number[]; removeItems?: number[] }[] }[];
  tokens?: Record<string, Record<string, number | number[]>>;
}

/** Imported loot (AtlasLoot) + officers' corrections from config/loot.json. */
function mergeLoot(base: LootConfig, overlay: LootOverlay): LootConfig {
  const raids = structuredClone(base.raids);
  for (const o of overlay.raids ?? []) {
    let r = raids.find((x) => x.id === o.id);
    if (!r) {
      r = { id: o.id, name: o.name ?? { en: o.id, fr: o.id }, size: o.size ?? 0, bosses: [] };
      raids.push(r);
    }
    if (o.name) r.name = o.name;
    if (o.size) r.size = o.size;
    for (const ob of o.bosses ?? []) {
      let b = r.bosses.find((x) => x.id === ob.id);
      if (!b) {
        b = { id: ob.id, name: ob.name ?? { en: ob.id, fr: ob.id }, items: [] };
        r.bosses.push(b);
      }
      if (ob.name) b.name = ob.name;
      const remove = new Set(ob.removeItems ?? []);
      b.items = [...new Set([...b.items, ...(ob.items ?? [])])].filter((id) => !remove.has(id));
    }
  }
  const tokens: LootConfig["tokens"] = structuredClone(base.tokens ?? {});
  for (const [tid, map] of Object.entries(overlay.tokens ?? {})) {
    tokens[tid] = Object.fromEntries(Object.entries(map).map(([c, v]) => [c, Array.isArray(v) ? v : [v]]));
  }
  return { raids, tokens, items: base.items };
}

async function main() {
  const startedAt = new Date().toISOString();
  const errors: string[] = [];
  const cfg = await readJson<GuildConfig>(path.join(ROOT, "config/guild.json"), null as never);
  const weightsFile = await readJson<WeightsFile>(path.join(ROOT, "config/stat-weights.json"), null as never);
  // In-game export (addon/MinuitBisExport, uploaded to imports/): item stats + the raid loot lists
  // the addon read from AtlasLoot. Its loot lists replace config/loot-atlasloot.json, so new loot
  // arrives without anyone running the importer.
  const importedLoot = await readJson<LootConfig>(path.join(ROOT, "config/loot-atlasloot.json"), { raids: [], tokens: {} });
  const addonFile = path.join(ROOT, "imports/MinuitBisExport.lua");
  let addonExport: AddonExport | null = null;
  if (existsSync(addonFile)) {
    try {
      const englishNames = Object.fromEntries(Object.entries(importedLoot.items ?? {}).map(([id, i]) => [id, i.name]));
      addonExport = readAddonExport(await readFile(addonFile, "utf8"), englishNames);
    } catch (err) {
      errors.push(`imports/MinuitBisExport.lua could not be read: ${(err as Error).message}`);
    }
  }
  const baseLoot: LootConfig = addonExport?.loot
    ? { ...addonExport.loot, items: { ...importedLoot.items, ...addonExport.loot.items } }
    : importedLoot;
  const loot = mergeLoot(baseLoot, await readJson<LootOverlay>(path.join(ROOT, "config/loot.json"), { raids: [] }));
  const lootSource = addonExport?.loot ? ("export" as const) : ("importer" as const);
  for (const w of addonExport?.lootWarnings ?? []) errors.push(`Loot lists from the in-game export: ${w}`);
  const sourcesCfg = await readJson<{ items: Record<string, ItemSource> }>(path.join(ROOT, "config/item-sources.json"), { items: {} });
  const bonusCfg = await readJson<{ bonus: BonusTable; manualItems: Partial<CatalogItem>[] }>(path.join(ROOT, "config/item-bonus.json"), { bonus: {}, manualItems: [] });
  // BiS lists from guides (config/bis/<spec>.json, e.g. Icy Veins)
  const guides = await readGuides(path.join(ROOT, "config/bis"), errors);

  const prevMeta = await readJson<Meta | null>(path.join(OUT, "meta.json"), null);
  const catalog = new Map<number, CatalogItem>(
    (await readJson<CatalogItem[]>(path.join(CACHE, "catalog.json"), [])).map((i) => [i.id, i]),
  );
  const staticMisses = await readJson<Record<string, string>>(path.join(CACHE, "static-misses.json"), {});

  const api = BlizzardClient.fromEnv();

  // ---- Roster ------------------------------------------------------------
  const guildPath = `/data/wow/guild/${encodeURIComponent(cfg.guildSlug)}`;
  const [guildRes, rosterRes] = [await api.guild(guildPath), await api.guildRoster(guildPath)];
  if (!rosterRes.ok) {
    // Without a roster we can't do anything useful: keep everything as is.
    const msg = `Guild roster failed (HTTP ${rosterRes.status}); keeping previous data.`;
    console.error(msg);
    if (prevMeta) await writeJson(path.join(OUT, "meta.json"), { ...prevMeta, generatedAt: startedAt, errors: [msg] });
    process.exitCode = 1;
    return;
  }
  const members: Json[] = (rosterRes.data as Json).members ?? [];
  const exclude = new Set(cfg.excludeRaiders.map((s) => s.toLocaleLowerCase("fr-FR")));
  const raiders = new Map<string, { slug: string; rank: number; classId?: number }>();
  for (const m of members) {
    const c = m.character;
    const slug = String(c.slug ?? `${c.name}-${c.surname}`).toLocaleLowerCase("fr-FR");
    if (cfg.raiderRanks.includes(m.rank) && (c.level ?? 0) >= cfg.minLevel && !exclude.has(slug)) {
      raiders.set(slug, { slug, rank: m.rank, classId: c.playable_class?.id });
    }
  }
  for (const s of cfg.extraRaiders) {
    const slug = s.toLocaleLowerCase("fr-FR");
    if (!raiders.has(slug)) {
      const m = members.find((x) => String(x.character.slug).toLocaleLowerCase("fr-FR") === slug);
      raiders.set(slug, { slug, rank: m?.rank ?? 99, classId: m?.character?.playable_class?.id });
    }
  }
  console.log(`Roster: ${members.length} members, ${raiders.size} raiders`);

  // ---- Characters --------------------------------------------------------
  interface Fetched {
    slug: string; rank: number; profile: Json; equipment: Json; specs: Json | null; avatar?: string;
  }
  const fetched: Fetched[] = [];
  const failed: { slug: string; rank: number; reason: string }[] = [];
  await pool([...raiders.values()], 4, async (r) => {
    const enc = encodeURIComponent(r.slug);
    const [p, e] = [await api.character(enc), await api.characterEquipment(enc)];
    if (!p.ok || !e.ok) {
      failed.push({ slug: r.slug, rank: r.rank, reason: `profile HTTP ${p.status}, equipment HTTP ${e.status}` });
      return;
    }
    const s = await api.characterSpecializations(enc);
    const media = await api.characterMedia(enc);
    const avatar = (media.data as Json)?.assets?.find((a: Json) => a.key === "avatar")?.value;
    fetched.push({ slug: r.slug, rank: r.rank, profile: p.data, equipment: e.data, specs: s.ok ? s.data : null, avatar });
  });
  console.log(`Characters: ${fetched.length} fetched, ${failed.length} failed`);

  // Other max-level guild members: only their gear, to learn the stats of more items
  // (Blizzard's item API lacks most new Forever items, so worn gear is our best source).
  const others = members.filter((m) => {
    const slug = String(m.character.slug ?? "").toLocaleLowerCase("fr-FR");
    return slug && !raiders.has(slug) && (m.character.level ?? 0) >= cfg.minLevel;
  });
  const otherEquipment: Json[] = [];
  await pool(others, 4, async (m) => {
    const e = await api.characterEquipment(encodeURIComponent(String(m.character.slug).toLocaleLowerCase("fr-FR")));
    if (e.ok) otherEquipment.push(e.data);
  });
  console.log(`Gear scan of other members: ${otherEquipment.length}/${others.length}`);

  // ---- Catalog: equipment payloads (primary source of stats) --------------
  const equippedIdsAll = new Set<number>();
  for (const eqp of [...fetched.map((f) => f.equipment), ...otherEquipment]) {
    for (const it of eqp.equipped_items ?? []) {
      const item = itemFromPayload(it, "equipment");
      if (!item.id) continue;
      equippedIdsAll.add(item.id);
      catalog.set(item.id, mergeItem(catalog.get(item.id), item));
    }
  }

  // Stats from the in-game export for items Blizzard's web API lacks (worn gear still wins: it has FR + EN)
  let addonInfo: Meta["addonExport"];
  if (addonExport) {
    for (const [id, item] of addonExport.items) {
      const old = catalog.get(id);
      if (old?.origin === "equipment") {
        old.itemLevel ??= item.itemLevel;
        old.classes ??= item.classes;
      } else {
        catalog.set(id, mergeItem(old, item));
      }
    }
    addonInfo = {
      items: addonExport.items.size, locale: addonExport.locale, lootSource,
      at: addonExport.finishedAt ? new Date(addonExport.finishedAt * 1000).toISOString() : undefined,
    };
    console.log(`Addon export: ${addonExport.items.size} items (${addonExport.locale}), loot lists from ${lootSource}`);
  }

  // Items we must know about: loot tables, tokens' class items, guide BiS lists
  const wanted = new Set<number>();
  for (const raid of loot.raids) for (const b of raid.bosses) for (const id of b.items) wanted.add(id);
  for (const map of Object.values(loot.tokens)) for (const ids of Object.values(map)) for (const id of ids) wanted.add(id);
  for (const g of Object.values(guides)) for (const id of guideItemIds(g)) wanted.add(id);

  // ---- Catalog: static item API (item level, unknown items) and icons -------
  const now = Date.now();
  const recentlyMissed = (id: number) => {
    const t = staticMisses[id];
    return !!t && now - Date.parse(t) < STATIC_RETRY_DAYS * 86400_000;
  };
  const needStatic = [...new Set([...wanted, ...equippedIdsAll])].filter((id) => {
    const c = catalog.get(id);
    if (c && c.origin !== "manual" && !c.statsUnknown && c.itemLevel) return false; // complete
    return !recentlyMissed(id);
  });
  await pool(needStatic, 4, async (id) => {
    const r = await api.item(id);
    if (!r.ok) {
      staticMisses[id] = new Date().toISOString();
      return;
    }
    delete staticMisses[id];
    const d = r.data as Json;
    const old = catalog.get(id);
    if (!old || ["manual", "static", "atlasloot", "guide", "logs"].includes(old.origin)) {
      const fresh = itemFromPayload({ ...d.preview_item, item: { id } }, "static", { itemLevel: d.level });
      catalog.set(id, mergeItem(old, fresh));
    } else {
      old.itemLevel = d.level ?? old.itemLevel;
    }
  });
  const needIcon = [...catalog.values()].filter((i) => !i.icon && (equippedIdsAll.has(i.id) || wanted.has(i.id)));
  await pool(needIcon, 4, async (item) => {
    const r = await api.itemMedia(item.id);
    const icon = (r.data as Json)?.assets?.find((a: Json) => a.key === "icon")?.value;
    if (icon) item.icon = icon;
  });

  // ---- Top players' gear (Warcraft Logs): optional, never breaks the sync ----
  const topGear = await readJson<TopGearCache>(path.join(CACHE, "top-gear.json"), { specs: {}, items: {} });
  let topGearInfo: Meta["topGear"];
  const wcl = WclClient.fromEnv();
  if (wcl) {
    try {
      const run = await refreshTopGear(wcl, weightsFile.specs, topGear);
      errors.push(...run.errors);
      topGearInfo = { specs: Object.keys(topGear.specs).length, refreshed: run.refreshed.length, queries: run.queries, pointsLeft: run.pointsLeft };
      console.log(`Warcraft Logs: ${run.refreshed.length} specs refreshed (${run.queries} queries), ${Object.keys(topGear.specs).length} specs known`);
    } catch (err) {
      errors.push(`Warcraft Logs: ${(err as Error).message}`);
    }
  }
  // What the web shows: per slot the items at least 5% of the spec's top players wear (5 at most)
  const topGearOut: TopGearFile = {
    generatedAt: startedAt, source: { name: "Warcraft Logs", url: WCL_SITE }, specs: {},
  };
  for (const [key, spec] of Object.entries(topGear.specs)) {
    if (!weightsFile.specs[key] || !spec.players) continue;
    const slots: typeof spec.slots = {};
    for (const [g, list] of Object.entries(spec.slots) as [keyof typeof spec.slots, { id: number; n: number }[]][]) {
      const keep = list.filter((e) => e.n >= 2 && e.n / spec.players >= 0.05).slice(0, 5);
      if (keep.length) slots[g] = keep;
    }
    topGearOut.specs[key] = { ...spec, slots };
  }
  const topGearIds = new Set(Object.values(topGearOut.specs).flatMap((s) => Object.values(s.slots).flatMap((l) => (l ?? []).map((e) => e.id))));
  // The logs know item levels Blizzard's equipment payload lacks, and items nobody here wears
  for (const [id, info] of Object.entries(topGear.items)) {
    const it = catalog.get(Number(id));
    if (it) it.itemLevel ??= info.itemLevel;
    else if (topGearIds.has(Number(id))) catalog.set(Number(id), stubFromLogs(Number(id), info));
  }

  // Manual items (officers) fill gaps the API can't
  for (const m of bonusCfg.manualItems ?? []) {
    if (!m.id || (catalog.get(m.id) && catalog.get(m.id)!.origin !== "manual")) continue;
    catalog.set(m.id, {
      name: { en: String(m.id), fr: String(m.id) }, quality: "EPIC", inventoryType: "NON_EQUIP", itemClass: 4, itemSubclass: 0,
      subclassName: { en: "", fr: "" }, stats: {}, ...m, id: m.id, origin: "manual", updatedAt: startedAt,
    } as CatalogItem);
  }

  // Items still unknown: name/slot from AtlasLoot so the loot page can show them (not scored)
  for (const [id, info] of Object.entries(loot.items ?? {})) {
    const n = Number(id);
    const existing = catalog.get(n);
    if (existing && !["atlasloot", "guide", "logs"].includes(existing.origin)) continue;
    const stub = stubFromAtlasLoot(n, info);
    if (stub) catalog.set(n, { ...stub, icon: existing?.icon, ...(existing?.itemLevel ? { itemLevel: existing.itemLevel } : {}) });
  }
  // ...and from the guide BiS lists: name only, the slot is where the list puts it
  addGuideStubs(guides, catalog, errors);
  const needStubIcon = [...catalog.values()].filter((i) => ["atlasloot", "guide", "logs"].includes(i.origin) && !i.icon);
  await pool(needStubIcon, 4, async (item) => {
    const r = await api.itemMedia(item.id);
    const icon = (r.data as Json)?.assets?.find((a: Json) => a.key === "icon")?.value;
    if (icon) item.icon = icon;
  });

  // Sources
  for (const item of catalog.values()) item.sources = undefined;
  const addSource = (id: number, s: ItemSource) => {
    const it = catalog.get(id);
    if (it) (it.sources ??= []).push(s);
  };
  for (const raid of loot.raids) for (const b of raid.bosses) for (const id of b.items) {
    addSource(id, { type: "raid", raid: raid.id, boss: b.id });
    const token = loot.tokens[String(id)];
    if (token) for (const ids of Object.values(token)) for (const cid of ids) addSource(cid, { type: "raid", raid: raid.id, boss: b.id });
  }
  for (const [id, s] of Object.entries(sourcesCfg.items ?? {})) addSource(Number(id), s);

  // ---- Per-character computation -------------------------------------------
  const tokenIds = new Set(Object.keys(loot.tokens).map(Number));
  const poolItems = [...catalog.values()].filter((i) => slotGroupOf(i.inventoryType) && !tokenIds.has(i.id) && !i.statsUnknown);
  const unweighted = new Set<string>();
  const allWeights = Object.values(weightsFile.specs).flatMap((s) => [s.weights, ...Object.values(s.talentWeights ?? {})]);
  for (const i of poolItems) for (const st of Object.keys(i.stats)) if (!allWeights.some((w) => weightOf(w, st))) unweighted.add(st);
  const talentCheck = { read: 0, hitTexts: new Set<string>() };

  const characters: CharacterData[] = [];
  const contexts = new Map<number, CharContext>();
  for (const f of fetched) {
    const p = f.profile;
    const classId: number = p.character_class?.id;

    const equippedItems: Partial<Record<EquipSlot, CatalogItem>> = {};
    const enchants: Partial<Record<EquipSlot, L10n>> = {};
    for (const it of f.equipment.equipped_items ?? []) {
      const slot = equipSlotOf(it.slot?.type ?? "");
      const c = catalog.get(it.item?.id);
      if (!slot || !c) continue;
      equippedItems[slot] = c;
      const ench = it.enchantments?.find((e: Json) => e.enchantment_slot?.type === "PERMANENT") ?? it.enchantments?.[0];
      if (ench?.display_string) enchants[slot] = l10n(ench.display_string);
    }

    // Spec: override > most talent points (the gear splits cat and bear) > first spec of the class
    const groups: Json[] = f.specs?.specialization_groups ?? [];
    const active = groups.find((g) => g.is_active) ?? groups[0];
    const talentPoints = (active?.specializations ?? []).map((s: Json) => ({
      name: l10n(s.specialization_name ?? s.specialization?.name), points: s.spent_points ?? 0,
    }));
    const top = [...talentPoints].sort((a, b) => b.points - a.points)[0];
    const { specKey, source: specSource } = chooseSpec({
      specs: weightsFile.specs, classId, override: cfg.specOverrides[f.slug],
      topTree: top && top.points > 0 ? top.name.en : undefined, equipped: equippedItems,
    });
    const spec = weightsFile.specs[specKey];

    // Talents: some change the weights (talentWeights), and their hit counts toward the hit cap
    const talents = readTalents(active);
    if (talents.found) talentCheck.read++;
    for (const t of talents.hitTexts) talentCheck.hitTexts.add(t);
    const { weights, applied } = weightsFor(spec, talents);
    const caps = capsFor(spec, weights, equippedItems, talents);

    // The spec's guide list decides the BiS; its items are fine whatever their armor type
    const guide = guides[specKey];
    const ctx: CharContext = {
      classId, level: p.level ?? 60, specKey, weights, bonus: bonusCfg.bonus ?? {}, equipped: equippedItems,
      caps: caps.states, shield: !!spec?.shield,
      offTypeOk: new Set([...guideItemIds(guide), ...popularItems(topGear.specs[specKey], 0.1)]),
    };
    contexts.set(p.id, ctx);
    const score = makeScorer(ctx);
    const bis = computeBis(ctx, poolItems, guide?.slots, score, (id) => catalog.get(id));
    const wishlist = computeWishlist(ctx, poolItems, bis, score);

    const equipped: EquippedItem[] = (Object.entries(equippedItems) as [EquipSlot, CatalogItem][]).map(([slot, it]) => ({
      slot, itemId: it.id, score: score(it, slot === "off_hand"), ...(enchants[slot] ? { enchant: enchants[slot] } : {}),
    }));
    const ilvls = Object.values(equippedItems).map((i) => i?.itemLevel).filter((x): x is number => !!x);

    characters.push({
      id: p.id, slug: f.slug, name: p.name, surname: p.surname ?? "", level: p.level, rank: f.rank,
      classId, className: l10n(p.character_class?.name), specKey,
      specName: spec?.name ?? { en: "?", fr: "?" }, specSource, talentPoints,
      ...(caps.status.length ? { caps: caps.status } : {}),
      ...(applied.length ? { talentAdjust: applied } : {}),
      avatar: f.avatar, equipped, bis, ...(guide?.source ? { bisSource: guide.source } : {}), bisCompletion: bisCompletion(bis),
      avgItemLevel: ilvls.length ? Math.round((ilvls.reduce((a, b) => a + b, 0) / ilvls.length) * 10) / 10 : null,
      itemLevelKnown: ilvls.length, wishlist, updatedAt: startedAt, stale: false,
    });
  }

  // Failed characters: keep last good file, marked stale
  for (const fl of failed) {
    const prev = (await readJson<RosterEntry[]>(path.join(OUT, "roster.json"), [])).find((r) => r.slug === fl.slug);
    const prevChar = prev ? await readJson<CharacterData | null>(path.join(OUT, "characters", `${prev.id}.json`), null) : null;
    if (prevChar) {
      characters.push({ ...prevChar, stale: true, staleReason: fl.reason, rank: fl.rank });
    } else {
      errors.push(`${fl.slug}: ${fl.reason} (no earlier data)`);
    }
  }

  // ---- Loot rankings ------------------------------------------------------
  // BiS items each character doesn't wear yet; unknown gains (null) rank after known ones
  const missingBis = new Map(characters.map((c) => [c.id, new Set(c.bis.filter((b) => b.itemId !== null && !b.owned).map((b) => b.itemId!))]));
  const byGain = (a: number | null, b: number | null) => Math.sign((b ?? -Infinity) - (a ?? -Infinity)) || 0;
  const lootOut: LootRaid[] = loot.raids.map((raid) => ({
    id: raid.id, name: raid.name, size: raid.size,
    bosses: raid.bosses.map((b) => ({
      id: b.id, name: b.name,
      items: b.items.map((id) => {
        const token = loot.tokens[String(id)];
        const candidates: LootRaid["bosses"][number]["items"][number]["candidates"] = [];
        for (const ch of characters) {
          const ctx = contexts.get(ch.id);
          if (!ctx) continue; // stale characters: skip rather than rank on old gear
          // A token can turn into several pieces (one per spec set): rank the best one for this character
          const options = (token ? token[String(ch.classId)] ?? [] : [id])
            .map((x) => catalog.get(x)).filter((x): x is CatalogItem => !!x);
          let best: { item: CatalogItem; gain: number | null; isBis: boolean } | null = null;
          for (const item of options) {
            // In their BiS list and not worn yet: a candidate even when we can't score the item
            const isBis = missingBis.get(ch.id)?.has(item.id) ?? false;
            const gain = item.statsUnknown ? null : upgradeFor(ctx, item)?.gain ?? null;
            if (!isBis && (gain === null || gain <= 0)) continue;
            if (!best || Number(isBis) > Number(best.isBis) || (isBis === best.isBis && byGain(gain, best.gain) < 0)) {
              best = { item, gain, isBis };
            }
          }
          if (!best) continue;
          candidates.push({ characterId: ch.id, gain: best.gain, isBis: best.isBis, resolvedItemId: best.item.id });
        }
        candidates.sort((a, b) => Number(b.isBis) - Number(a.isBis) || byGain(a.gain, b.gain));
        return { itemId: id, ...(token ? { tokenFor: token } : {}), candidates };
      }),
    })),
  }));

  // ---- Write --------------------------------------------------------------
  const usedIds = new Set<number>();
  for (const c of characters) {
    c.equipped.forEach((e) => usedIds.add(e.itemId));
    c.bis.forEach((b) => b.itemId && usedIds.add(b.itemId));
    c.wishlist.forEach((w) => { usedIds.add(w.itemId); w.replaces.forEach((r) => usedIds.add(r)); });
  }
  for (const id of topGearIds) usedIds.add(id);
  for (const r of lootOut) for (const b of r.bosses) for (const i of b.items) {
    usedIds.add(i.itemId);
    i.candidates.forEach((c) => usedIds.add(c.resolvedItemId));
  }
  const items: Record<number, CatalogItem> = {};
  for (const id of usedIds) {
    const it = catalog.get(id);
    if (it) items[id] = it;
  }

  const roster: RosterEntry[] = characters
    .map((c) => ({
      id: c.id, slug: c.slug, name: c.name, surname: c.surname, classId: c.classId, className: c.className,
      specKey: c.specKey, specName: c.specName, rank: c.rank, avgItemLevel: c.avgItemLevel,
      bisCompletion: c.bisCompletion, topUpgrades: c.wishlist.slice(0, 3), updatedAt: c.updatedAt,
      stale: c.stale, avatar: c.avatar,
    }))
    .sort((a, b) => a.classId - b.classId || a.name.localeCompare(b.name));

  // Remove files of characters who are no longer raiders
  const charDir = path.join(OUT, "characters");
  if (existsSync(charDir)) {
    const keep = new Set(characters.map((c) => `${c.id}.json`));
    for (const f of await readdir(charDir)) if (!keep.has(f)) await rm(path.join(charDir, f));
  }
  for (const c of characters) await writeJson(path.join(charDir, `${c.id}.json`), c);
  await writeJson(path.join(OUT, "roster.json"), roster);
  await writeJson(path.join(OUT, "items.json"), items);
  await writeJson(path.join(OUT, "loot.json"), lootOut);
  await writeJson(path.join(OUT, "top-gear.json"), topGearOut);
  const { _help, ...weightsPublic } = weightsFile as WeightsFile & { _help?: string };
  void _help;
  await writeJson(path.join(OUT, "weights.json"), weightsPublic);
  const gd = guildRes.data as Json;
  const meta: Meta = {
    guild: { name: gd?.name ?? cfg.guildName, slug: cfg.guildSlug, memberCount: gd?.member_count ?? members.length },
    region: cfg.region, generatedAt: startedAt,
    lastSuccessAt: fetched.length ? startedAt : prevMeta?.lastSuccessAt ?? startedAt,
    raiderCount: characters.length, staleCount: characters.filter((c) => c.stale).length,
    errors, catalogSize: catalog.size, unweightedStats: [...unweighted].sort(),
    ...(addonInfo ? { addonExport: addonInfo } : {}),
    talentCheck: { read: talentCheck.read, hitTexts: [...talentCheck.hitTexts].sort().slice(0, 30) },
    ...(topGearInfo ? { topGear: topGearInfo } : {}),
  };
  await writeJson(path.join(OUT, "meta.json"), meta);
  await writeJson(path.join(CACHE, "catalog.json"), [...catalog.values()].sort((a, b) => a.id - b.id));
  await writeJson(path.join(CACHE, "static-misses.json"), staticMisses);
  await writeJson(path.join(CACHE, "top-gear.json"), topGear);

  console.log(`Done: ${characters.length} characters (${meta.staleCount} stale), ${catalog.size} items in catalog, ${api.requestCount} API requests.`);
  if (errors.length) console.log("Errors:\n  " + errors.join("\n  "));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
