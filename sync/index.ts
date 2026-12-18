/**
 * Sync: Warcraft Logs -> the guild's raids -> static JSON for the website.
 *
 *   guild roster (Blizzard API, only to know who is in the guild)
 *   -> the guild's reports on forever.warcraftlogs.com (config/guild.json)
 *   -> each new or changed report: parses, buffs at each pull, weapon oils, potions, deaths (data/reports/)
 *   -> per raider, per raid night and per boss: web/public/data/*.json
 *
 * Errors never wipe data: a report that fails keeps its last cached copy, and without Warcraft Logs
 * the site keeps showing the last good data.
 * Run: npm run sync   (needs WCL_CLIENT_ID / WCL_CLIENT_SECRET; BLIZZARD_CLIENT_ID / _SECRET optional)
 */
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { BlizzardClient } from "./blizzard.js";
import { WclClient, WCL_SITE } from "./wcl.js";
import { Consumables, type ConsumablesConfig } from "./consumables.js";
import { fetchReport, fetchZones, findGuildId, listReports, refreshRanks, type CachedReport, type WclZone } from "./logs.js";
import { build, keyOf } from "./build.js";
import type { L10n, Meta } from "../shared/types.js";

type Json = any; // Raw Blizzard payloads

const ROOT = path.resolve(import.meta.dirname, "..");
const OUT = path.join(ROOT, "web/public/data");
const CACHE = path.join(ROOT, "data");
const REPORTS = path.join(CACHE, "reports");
/** Parses keep moving while new logs come in: re-read them daily for a week after the raid. */
const RERANK_DAYS = 7;
const RERANK_EVERY_HOURS = 20;
/** Points kept free for anything else using the key this hour. */
const POINTS_RESERVE = 120;
/** A raid night costs about 55 points (20 players); a 40-player one about twice that. */
const POINTS_PER_REPORT = 110;

interface GuildConfig {
  guildName: string;
  region: string;
  warcraftLogs: string;
  since: string;
  keepWeeks: number;
  blizzardGuildSlug: string;
  membersOnly: boolean;
  include: string[];
  exclude: string[];
}

async function readJson<T>(file: string, fallback: T): Promise<T> {
  try {
    return JSON.parse(await readFile(file, "utf8")) as T;
  } catch {
    return fallback;
  }
}
async function writeJson(file: string, data: unknown, pretty = true) {
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, (pretty ? JSON.stringify(data, null, 1) : JSON.stringify(data)) + "\n");
}

/** Guild members as the site last knew them (from the current summary.json), or null. */
async function previousMembers(): Promise<Set<string> | null> {
  const prev = await readJson<{ raiders?: { key: string; member: boolean }[] } | null>(path.join(OUT, "summary.json"), null);
  const keys = prev?.raiders?.filter((r) => r.member).map((r) => r.key) ?? [];
  return keys.length ? new Set(keys) : null;
}

/**
 * Who is in the guild, from Blizzard's roster. When it can't be read, the members the site last knew;
 * null (nobody left out) only when there is no previous list either.
 */
async function guildMembers(slug: string, errors: string[]): Promise<Set<string> | null> {
  let api: BlizzardClient;
  try {
    api = BlizzardClient.fromEnv();
  } catch {
    console.log("Blizzard API: no key, using the members the site last knew");
    return previousMembers();
  }
  const res = await api.guildRoster(`/data/wow/guild/${encodeURIComponent(slug)}`);
  const members: Json[] = (res.data as Json)?.members ?? [];
  if (!res.ok || !members.length) {
    const prev = await previousMembers();
    errors.push(`Blizzard guild roster failed (HTTP ${res.status}): ${prev ? "using the members the site last knew" : "every player in the guild's logs is shown"}`);
    return prev;
  }
  const keys = new Set<string>();
  for (const m of members) {
    const c = m.character ?? {};
    const key = keyOf(String(c.slug ?? `${c.name ?? ""} ${c.surname ?? ""}`));
    if (key) keys.add(key);
  }
  console.log(`Guild roster: ${keys.size} members`);
  return keys;
}

/**
 * `npm run rebuild`: rebuilds the site data from the cached reports without calling any API, e.g. after
 * changing config/consumables.json. Guild members are taken from the current site data.
 */
async function rebuildOffline() {
  const cfg = await readJson<GuildConfig>(path.join(ROOT, "config/guild.json"), null as never);
  const zoneNames = (await readJson<{ names: Record<string, L10n> }>(path.join(ROOT, "config/raids.json"), { names: {} })).names;
  const consumables = new Consumables(await readJson<ConsumablesConfig>(path.join(ROOT, "config/consumables.json"), null as never));
  const members = await previousMembers();
  const reports: CachedReport[] = [];
  for (const f of await readdir(REPORTS).catch(() => [])) {
    const r = await readJson<CachedReport | null>(path.join(REPORTS, f), null);
    if (r) reports.push(r);
  }
  const out = build(reports, {
    site: WCL_SITE,
    zones: await readJson<WclZone[]>(path.join(CACHE, "zones.json"), []),
    zoneNames,
    members,
    membersOnly: cfg.membersOnly,
    include: cfg.include,
    exclude: cfg.exclude,
    consumables,
  });
  await writeSite(out);
  console.log(`Rebuilt from ${reports.length} cached reports: ${out.summary.raiders.length} raiders`);
}

async function writeSite(out: ReturnType<typeof build>) {
  for (const dir of ["nights", "raiders"]) await rm(path.join(OUT, dir), { recursive: true, force: true });
  for (const n of out.nights) await writeJson(path.join(OUT, "nights", `${n.code}.json`), n, false);
  for (const r of out.raiders) await writeJson(path.join(OUT, "raiders", `${r.key}.json`), r, false);
  await writeJson(path.join(OUT, "summary.json"), out.summary, false);
}

async function main() {
  const startedAt = new Date();
  const errors: string[] = [];
  const cfg = await readJson<GuildConfig>(path.join(ROOT, "config/guild.json"), null as never);
  const zoneNames = (await readJson<{ names: Record<string, L10n> }>(path.join(ROOT, "config/raids.json"), { names: {} })).names;
  const consumables = new Consumables(await readJson<ConsumablesConfig>(path.join(ROOT, "config/consumables.json"), null as never));
  const prevMeta = await readJson<Meta | null>(path.join(OUT, "meta.json"), null);

  const wcl = WclClient.fromEnv();
  const fail = async (msg: string) => {
    console.error(msg);
    if (prevMeta) await writeJson(path.join(OUT, "meta.json"), { ...prevMeta, generatedAt: startedAt.toISOString(), errors: [msg] });
    process.exitCode = 1;
  };
  if (!wcl) return fail("Missing WCL_CLIENT_ID / WCL_CLIENT_SECRET: add them as GitHub Actions secrets.");

  const members = await guildMembers(cfg.blizzardGuildSlug, errors);

  const guild = await findGuildId(wcl, cfg.warcraftLogs);
  if (!guild.id) return fail(guild.error ?? "Warcraft Logs: guild not found");

  const zones: WclZone[] = (await fetchZones(wcl)) ?? (await readJson<WclZone[]>(path.join(CACHE, "zones.json"), []));
  await writeJson(path.join(CACHE, "zones.json"), zones);

  const since = Math.max(Date.parse(`${cfg.since}T00:00:00Z`) || 0, startedAt.getTime() - cfg.keepWeeks * 7 * 86400_000);
  const listed = await listReports(wcl, guild.id, since);
  if (listed.error) errors.push(listed.error);

  // Cache: one file per report; reports older than the window are dropped
  await mkdir(REPORTS, { recursive: true });
  const cached = new Map<string, CachedReport>();
  for (const f of await readdir(REPORTS)) {
    if (!f.endsWith(".json")) continue;
    const r = await readJson<CachedReport | null>(path.join(REPORTS, f), null);
    if (r && r.start >= since) cached.set(r.code, r);
    else await rm(path.join(REPORTS, f));
  }
  // A report deleted on Warcraft Logs disappears here too (only when the list came back complete)
  if (!listed.error) {
    const live = new Set(listed.list.map((r) => r.code));
    for (const code of [...cached.keys()]) {
      if (!live.has(code)) {
        cached.delete(code);
        await rm(path.join(REPORTS, `${code}.json`), { force: true });
      }
    }
  }

  // New or changed reports first (newest first), then parses of recent raids
  const castIds = consumables.castIds().join(",");
  let fetched = 0;
  let reranked = 0;
  let skipped = 0;
  const budgetOk = async (need: number) => {
    const rl = await wcl.rateLimit();
    return !rl || rl.limitPerHour - rl.pointsSpentThisHour >= need + POINTS_RESERVE;
  };
  for (const entry of listed.list) {
    const old = cached.get(entry.code);
    const changed = !old || old.end !== entry.end || old.revision !== entry.revision || !consumables.castIds().every((id) => old.castIds.includes(id));
    if (!changed) continue;
    if (!(await budgetOk(POINTS_PER_REPORT))) {
      skipped++;
      continue;
    }
    const { report, errors: errs } = await fetchReport(wcl, entry.code, consumables);
    errors.push(...errs);
    if (!report) continue;
    cached.set(report.code, report);
    await writeJson(path.join(REPORTS, `${report.code}.json`), report, false);
    fetched++;
    console.log(`Report ${report.code}: ${report.pulls.length} boss pulls, ${report.pulls.filter((p) => p.kill).length} kills${errs.length ? `, ${errs.length} problems` : ""}`);
  }
  const now = startedAt.getTime();
  for (const report of cached.values()) {
    const age = now - report.end;
    const rankedAge = report.rankedAt ? now - Date.parse(report.rankedAt) : Infinity;
    if (age > RERANK_DAYS * 86400_000 || rankedAge < RERANK_EVERY_HOURS * 3600_000) continue;
    if (!report.pulls.some((p) => p.kill)) continue;
    if (!(await budgetOk(60))) break;
    errors.push(...(await refreshRanks(wcl, report)));
    await writeJson(path.join(REPORTS, `${report.code}.json`), report, false);
    reranked++;
  }
  if (skipped) errors.push(`${skipped} raid nights wait for the next run (Warcraft Logs points used up for this hour)`);
  console.log(`Warcraft Logs: ${listed.list.length} reports, ${fetched} read, ${reranked} re-ranked, ${skipped} waiting; cast ids ${castIds}`);

  // Website data
  const reports = [...cached.values()];
  const out = build(reports, {
    site: wcl.site,
    zones,
    zoneNames,
    members,
    membersOnly: cfg.membersOnly,
    include: cfg.include,
    exclude: cfg.exclude,
    consumables,
  });
  await writeSite(out);

  const rl = await wcl.rateLimit();
  const ok = !errors.some((e) => /failed|not found/i.test(e));
  const meta: Meta = {
    guild: { name: cfg.guildName, url: `${WCL_SITE}/guild/id/${guild.id}` },
    generatedAt: startedAt.toISOString(),
    lastSuccessAt: ok ? startedAt.toISOString() : prevMeta?.lastSuccessAt ?? startedAt.toISOString(),
    reports: reports.length,
    since: new Date(since).toISOString().slice(0, 10),
    errors,
    ...(rl ? { points: { spent: Math.round(rl.pointsSpentThisHour), limit: rl.limitPerHour } } : {}),
  };
  await writeJson(path.join(OUT, "meta.json"), meta);
  console.log(`Site data: ${out.summary.raiders.length} raiders, ${out.summary.nights.length} raid nights, ${wcl.requestCount} requests${errors.length ? `\nProblems:\n- ${errors.join("\n- ")}` : ""}`);
}

(process.argv.includes("--offline") ? rebuildOffline() : main()).catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
