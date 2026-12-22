/**
 * Sync: Blizzard (gear), Warcraft Logs (what top players wear) and config/ -> the JSON files of the website.
 *
 *   npm run sync     reads everything again (needs BLIZZARD_CLIENT_ID / BLIZZARD_CLIENT_SECRET)
 *   npm run rebuild  no API: rebuilds the site's files from what the last sync saved in data/
 *
 * Errors never wipe data: without a roster nothing changes, and a raider who can't be read keeps their
 * last known gear, marked stale. The logs are public: they hold counts, never a player's name.
 */
import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { readAddonExport, type AddonExport } from "./addon-import.js";
import type { LootConfig } from "./atlasloot.js";
import { BlizzardClient } from "./blizzard.js";
import { buildSite, topGearFile, topGearIds, type BuildOutput } from "./build.js";
import { completeWorn, mergeItem } from "./catalog.js";
import { addWornItems, fetchGuild, fetchIcons, fetchItems, type GuildConfig } from "./fetch.js";
import { guideItemIds, readGuides } from "./guides.js";
import type { History } from "./history.js";
import { brokenLine } from "./json.js";
import { completeTokens, knownLoot, mergeLoot, type LootOverlay } from "./loot.js";
import { addStubs } from "./stubs.js";
import { refreshTopGear, type TopGearCache } from "./top-gear.js";
import type { BonusTable } from "./upgrades.js";
import { WclClient } from "./wcl.js";
import type { CatalogItem, ItemSource, Meta, RaiderInput, WeightsFile } from "../shared/types.js";

const ROOT = path.resolve(import.meta.dirname, "..");
const config = (file: string) => path.join(ROOT, "config", file);
const cache = (file: string) => path.join(ROOT, "data", file);
const site = (file: string) => path.join(ROOT, "web/public/data", file);

/** A missing file gives the fallback; a broken one stops the sync rather than losing what it held. */
async function readJson<T>(file: string, fallback?: T): Promise<T> {
  if (fallback !== undefined && !existsSync(file)) return fallback;
  const text = await readFile(file, "utf8");
  const line = brokenLine(text);
  if (line) throw new Error(`${path.relative(ROOT, file)} could not be read: look at line ${line} (a comma, a quote or a bracket is missing)`);
  return JSON.parse(text) as T;
}

async function writeJson(file: string, data: unknown) {
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, JSON.stringify(data, null, 1) + "\n");
}

async function readConfig(errors: string[]) {
  const imported = await readJson<LootConfig>(config("loot-atlasloot.json"), { raids: [], tokens: {} });
  const addon = await readAddon(imported, errors);
  // The addon reads AtlasLoot in the game, so its loot lists are newer than the ones imported by hand
  const base: LootConfig = addon?.loot ? { ...addon.loot, items: { ...imported.items, ...addon.loot.items } } : imported;
  const { bonus, manualItems } = await readJson<{ bonus: BonusTable; manualItems: Partial<CatalogItem>[] }>(config("item-bonus.json"), { bonus: {}, manualItems: [] });
  const weights = await readJson<WeightsFile>(config("stat-weights.json"));
  return {
    addon, bonus, manualItems, weights,
    guild: await readJson<GuildConfig>(config("guild.json")),
    loot: mergeLoot(base, await readJson<LootOverlay>(config("loot.json"), { raids: [] })),
    sources: (await readJson<{ items: Record<string, ItemSource> }>(config("item-sources.json"), { items: {} })).items,
    guides: await readGuides(config("bis"), errors, Object.keys(weights.specs)),
  };
}

/** The in-game export (addon/MinuitBisExport, uploaded to imports/): item stats and AtlasLoot's raid lists. */
async function readAddon(imported: LootConfig, errors: string[]): Promise<AddonExport | null> {
  const file = path.join(ROOT, "imports/MinuitBisExport.lua");
  if (!existsSync(file)) return null;
  try {
    const englishNames = Object.fromEntries(Object.entries(imported.items ?? {}).map(([id, i]) => [id, i.name]));
    const addon = readAddonExport(await readFile(file, "utf8"), englishNames);
    for (const w of addon?.lootWarnings ?? []) errors.push(`Loot lists from the in-game export: ${w}`);
    return addon;
  } catch (err) {
    errors.push(`imports/MinuitBisExport.lua could not be read: ${(err as Error).message}`);
    return null;
  }
}

/** Items from the in-game export. Worn gear knows both languages and stays first; it takes only what Blizzard leaves out. */
function addExported(catalog: Map<number, CatalogItem>, exported: Map<number, CatalogItem>) {
  for (const [id, item] of exported) {
    const known = catalog.get(id);
    if (known?.origin !== "equipment") catalog.set(id, mergeItem(known, item));
  }
}

function completeStats(catalog: Map<number, CatalogItem>, exported: Map<number, CatalogItem>) {
  for (const [id, item] of catalog) {
    if (item.origin === "equipment" || item.origin === "static") catalog.set(id, completeWorn(item, exported.get(id)));
  }
}

async function writeSite(out: BuildOutput, meta: Meta) {
  const dir = site("characters");
  await mkdir(dir, { recursive: true });
  const keep = new Set(out.characters.map((c) => `${c.id}.json`));
  for (const f of await readdir(dir)) if (!keep.has(f)) await rm(path.join(dir, f));
  for (const c of out.characters) await writeJson(path.join(dir, `${c.id}.json`), c);
  await writeJson(site("roster.json"), out.roster);
  await writeJson(site("items.json"), out.items);
  await writeJson(site("loot.json"), out.loot);
  await writeJson(site("demand.json"), out.demand);
  await writeJson(site("bis.json"), out.bis);
  await writeJson(site("top-gear.json"), out.topGear);
  await writeJson(site("news.json"), out.news);
  await writeJson(site("meta.json"), meta);
}

async function main() {
  const offline = process.argv.includes("--offline");
  const startedAt = new Date().toISOString();
  const errors: string[] = [];
  const cfg = await readConfig(errors);
  const prevMeta = await readJson<Meta | null>(site("meta.json"), null);
  const catalog = new Map((await readJson<CatalogItem[]>(cache("catalog.json"), [])).map((i) => [i.id, i]));
  const misses = await readJson<Record<string, string>>(cache("static-misses.json"), {});
  const topGear = await readJson<TopGearCache>(cache("top-gear.json"), { specs: {}, items: {} });
  const history = await readJson<History | null>(cache("history.json"), null);
  let raiders = await readJson<RaiderInput[]>(cache("raiders.json"), []);
  let guild = prevMeta?.guild ?? { name: cfg.guild.guildName, slug: cfg.guild.guildSlug };

  // ---- Who raids and what they wear -----------------------------------------
  const api = offline ? null : BlizzardClient.fromEnv();
  const worn = new Set(raiders.flatMap((r) => r.gear.map((g) => g.itemId)));
  if (api) {
    const read = await fetchGuild(api, cfg.guild, raiders, startedAt);
    if (!read.ok) {
      console.error(`${read.error}: the site keeps its data.`);
      if (prevMeta) await writeJson(site("meta.json"), { ...prevMeta, generatedAt: startedAt, errors: [read.error] });
      process.exitCode = 1;
      return;
    }
    raiders = read.raiders;
    guild = { name: read.name ?? cfg.guild.guildName, slug: cfg.guild.guildSlug, memberCount: read.memberCount };
    errors.push(...read.errors);
    for (const id of addWornItems(catalog, read.payloads)) worn.add(id);
    console.log(`Blizzard: ${read.memberCount} members, ${raiders.length} raiders (${raiders.filter((r) => r.stale).length} not readable now), gear of ${read.payloads.length} characters`);
  }
  const exported = cfg.addon?.items ?? new Map<number, CatalogItem>();
  addExported(catalog, exported);

  // ---- What each spec's top players wear (optional) ----------------------------
  const wcl = offline ? null : WclClient.fromEnv();
  let topGearInfo = offline ? prevMeta?.topGear : undefined;
  if (wcl) {
    const run = await refreshTopGear(wcl, cfg.weights.specs, topGear).catch((err: Error) => ({ refreshed: [], queries: 0, pointsLeft: null, errors: [`Warcraft Logs: ${err.message}`] }));
    errors.push(...run.errors);
    topGearInfo = { specs: Object.keys(topGear.specs).length, refreshed: run.refreshed.length, queries: run.queries, pointsLeft: run.pointsLeft };
    console.log(`Warcraft Logs: ${run.refreshed.length} specs refreshed (${run.queries} queries), ${topGearInfo.specs} specs known`);
  }

  // ---- Items: Blizzard first, then a name and a slot for the ones it doesn't describe ------
  const loot = cfg.loot;
  loot.tokens = completeTokens(loot.tokens, loot.items ?? {}, [
    ...[...catalog.values()].map((i) => ({ ...i, name: i.name.en })),
    ...Object.entries(topGear.items).map(([id, i]) => ({ ...i, id: Number(id) })),
  ]);
  const pieces = Object.values(loot.tokens).flatMap((byClass) => Object.values(byClass).flat());
  const wanted = new Set([...worn, ...pieces, ...loot.raids.flatMap((r) => r.bosses.flatMap((b) => b.items))]);
  for (const g of Object.values(cfg.guides)) for (const id of guideItemIds(g)) wanted.add(id);
  if (api) await fetchItems(api, catalog, wanted, misses, startedAt);
  const fromLogs = new Set([...topGearIds(topGearFile({ topGear, weights: cfg.weights, now: startedAt })), ...pieces]);
  addStubs(catalog, { manualItems: cfg.manualItems, loot, topGear, fromLogs, guides: cfg.guides }, startedAt, errors);
  completeStats(catalog, exported);
  if (api) await fetchIcons(api, catalog);

  // ---- The site's files -----------------------------------------------------------
  // A rebuild tells the state of the last reading, not of now
  const readAt = raiders.map((r) => r.updatedAt).sort().at(-1) ?? startedAt;
  const out = buildSite({
    now: offline ? readAt : startedAt, raiders, catalog, loot: knownLoot(loot, (id) => catalog.has(id), errors), sources: cfg.sources, guides: cfg.guides, weights: cfg.weights,
    bonus: cfg.bonus, topGear, history, specOverrides: cfg.guild.specOverrides,
  });
  errors.push(...out.notes);
  const { addon } = cfg;
  const meta: Meta = {
    guild, region: cfg.guild.region, generatedAt: startedAt, lastSuccessAt: readAt,
    raiderCount: raiders.length, staleCount: raiders.filter((r) => r.stale).length,
    errors, catalogSize: catalog.size, unweightedStats: out.unweightedStats,
    ...(addon ? {
      addonExport: {
        items: addon.items.size, locale: addon.locale, lootSource: addon.loot ? "export" : "importer",
        ...(addon.finishedAt ? { at: new Date(addon.finishedAt * 1000).toISOString() } : {}),
      },
    } : {}),
    ...(topGearInfo ? { topGear: topGearInfo } : {}),
  };
  await writeSite(out, meta);
  await writeJson(cache("catalog.json"), [...catalog.values()].sort((a, b) => a.id - b.id));
  await writeJson(cache("static-misses.json"), misses);
  await writeJson(cache("top-gear.json"), topGear);
  await writeJson(cache("raiders.json"), raiders);
  await writeJson(cache("history.json"), out.history);

  const bossless = Object.values(out.items).filter((i) => !i.sources?.length && out.demand[i.id]?.want.some((w) => w.bis)).length;
  console.log(`Site: ${raiders.length} raiders, ${Object.values(out.bis).filter((b) => b.lists.length).length} specs with a BiS list, ${Object.keys(out.items).length} items (${bossless} BiS items without a source)${api ? `, ${api.requestCount} API requests` : ""}`);
  // On GitHub each one also shows on the page of the run
  for (const e of errors) console.log(process.env.GITHUB_ACTIONS ? `::warning title=To check::${e}` : `To check: ${e}`);
}

main().catch((err: Error) => {
  console.error(process.env.GITHUB_ACTIONS ? `::error title=The sync stopped::${err.message}` : err.message);
  console.error(err.stack);
  process.exit(1);
});
