/**
 * The guild's raids from Warcraft Logs (forever.warcraftlogs.com): its reports, and for each one the
 * boss pulls with every player's parse, buffs at the pull, weapon enchants, consumable casts and death.
 *
 * Each report becomes one file in data/reports/ (the cache, committed by the workflow): a finished
 * raid is read once, then again only if the report changes (live logging) or, for a week, once a
 * day for its parses, which Warcraft Logs keeps re-ranking while new logs come in.
 * Costs (Dec 2026): about 55 points for a 20-player raid night, out of 1000 per hour.
 */
import type { WclClient } from "./wcl.js";
import type { Consumables } from "./consumables.js";
import type { Metric, Role } from "../shared/types.js";

type Json = any; // Raw GraphQL answers

export interface CachedRank {
  pct: number;
  amount: number;
  metric: Metric;
  role: Role;
  spec: string;
  ilvl: number | null;
}

export interface CachedPull {
  id: number;
  boss: number;
  kill: boolean;
  /** Ms after the report start. */
  start: number;
  end: number;
  bossPct: number | null;
  size: number | null;
  /** Actor ids of the players in the pull. */
  players: number[];
  /** Actor id -> parse (kills only). */
  ranks: Record<string, CachedRank>;
  /** Actor id -> buff ids at the pull. */
  auras: Record<string, number[]>;
  /** Actor id -> temporary enchant ids on the weapons. */
  weapon: Record<string, number[]>;
  /** Actor id -> average item level at the pull. */
  ilvl: Record<string, number>;
  /** Actor id -> consumable spell id -> casts during the pull. */
  casts: Record<string, Record<string, number>>;
  /** Actor id -> first death (ms after the pull start) and what killed them. */
  deaths: Record<string, { t: number; by: string | null }>;
}

export interface CachedReport {
  code: string;
  revision: number | null;
  start: number;
  end: number;
  zone: number | null;
  zoneName: string | null;
  fetchedAt: string;
  rankedAt: string | null;
  /** Consumable spell ids whose casts were read. */
  castIds: number[];
  /** Actor id -> player. */
  actors: Record<string, { name: string; cls: string }>;
  /** Spell id -> name, for buffs at the pulls and casts kept. */
  names: Record<string, string>;
  /** Encounter id -> boss name (English). */
  bosses: Record<string, string>;
  pulls: CachedPull[];
}

export interface ReportListEntry {
  code: string;
  start: number;
  end: number;
  revision: number | null;
  zone: number | null;
}

export interface WclZone {
  id: number;
  name: string;
  bosses: { id: number; name: string }[];
}

/** Guild id from the guild's Warcraft Logs address (.../guild/id/838091 or .../guild/eu/normal/minuit). */
export async function findGuildId(wcl: WclClient, url: string): Promise<{ id: number | null; error?: string }> {
  const byId = url.match(/\/guild\/(?:[a-z-]+\/)?(\d+)(?:[/?#]|$)/)?.[1];
  if (byId) return { id: Number(byId) };
  const m = url.match(/\/guild\/([a-z]{2})\/([^/?#]+)\/([^/?#]+)/i);
  if (!m) return { id: null, error: `config/guild.json: "${url}" is not a Warcraft Logs guild address` };
  const r = await wcl.query<Json>(
    `query($n: String, $s: String, $r: String) { guildData { guild(name: $n, serverSlug: $s, serverRegion: $r) { id } } }`,
    { n: decodeURIComponent(m[3]).replace(/\+/g, " "), s: decodeURIComponent(m[2]), r: m[1].toUpperCase() },
  );
  const id = r.data?.guildData?.guild?.id;
  return id ? { id } : { id: null, error: `Warcraft Logs: guild not found (${r.errors.join("; ") || "no answer"})` };
}

/** Raids of WoW Forever on Warcraft Logs, with their bosses in order. */
export async function fetchZones(wcl: WclClient): Promise<WclZone[] | null> {
  const r = await wcl.query<Json>(`query { worldData { zones { id name expansion { id } encounters { id name } } } }`);
  const zones: Json[] = r.data?.worldData?.zones ?? [];
  if (!r.ok || !zones.length) return null;
  return zones
    .filter((z) => (z.encounters ?? []).length)
    .map((z) => ({ id: z.id, name: z.name, bosses: z.encounters.map((e: Json) => ({ id: e.id, name: e.name })) }));
}

/** The guild's reports since a date (ms), newest first. */
export async function listReports(wcl: WclClient, guildId: number, since: number): Promise<{ list: ReportListEntry[]; error?: string }> {
  const list: ReportListEntry[] = [];
  for (let page = 1; page <= 20; page++) {
    const r = await wcl.query<Json>(
      `query($id: Int, $start: Float, $page: Int) { reportData { reports(guildID: $id, startTime: $start, limit: 100, page: $page) {
        has_more_pages data { code startTime endTime revision zone { id } }
      } } }`,
      { id: guildId, start: since, page },
    );
    const block = r.data?.reportData?.reports;
    if (!r.ok || !block) return { list, error: `Warcraft Logs: report list failed (${r.errors.join("; ") || "no answer"})` };
    for (const x of block.data ?? []) {
      list.push({ code: x.code, start: x.startTime, end: x.endTime, revision: x.revision ?? null, zone: x.zone?.id ?? null });
    }
    if (!block.has_more_pages) break;
  }
  return { list: list.sort((a, b) => b.start - a.start) };
}

/** All pages of an events query. `vars.x` (a filter expression) is optional. */
async function allEvents(wcl: WclClient, code: string, args: string, vars: { f: number[]; x?: string }, errors: string[]): Promise<Json[]> {
  const out: Json[] = [];
  let start: number | null = null;
  for (let page = 0; page < 30; page++) {
    // GraphQL refuses declared variables that are not used: declare only what this page uses
    const decl = ["$code: String", "$f: [Int]", ...(vars.x !== undefined ? ["$x: String"] : []), ...(start !== null ? ["$start: Float"] : [])];
    const r: Awaited<ReturnType<typeof wcl.query<Json>>> = await wcl.query<Json>(
      `query(${decl.join(", ")}) { reportData { report(code: $code) {
        events(${args}, fightIDs: $f, limit: 10000${start !== null ? ", startTime: $start" : ""}) { data nextPageTimestamp }
      } } }`,
      { code, f: vars.f, ...(vars.x !== undefined ? { x: vars.x } : {}), ...(start !== null ? { start } : {}) },
    );
    const ev = r.data?.reportData?.report?.events;
    if (!r.ok || !ev) {
      errors.push(`${code}: events (${args.split(",")[0]}) failed: ${r.errors.join("; ") || "no answer"}`);
      break;
    }
    out.push(...(ev.data ?? []));
    if (!ev.nextPageTimestamp || ev.nextPageTimestamp === start) break;
    start = ev.nextPageTimestamp;
  }
  return out;
}

const ROLE: Record<string, Role> = { tanks: "tank", healers: "healer", dps: "dps" };
const fold = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

/** Parses of the report's kills: damage for tanks and dps, healing for healers. */
async function fetchRanks(wcl: WclClient, report: CachedReport, errors: string[]): Promise<void> {
  const kills = report.pulls.filter((p) => p.kill).map((p) => p.id);
  if (!kills.length) return;
  const r = await wcl.query<Json>(
    `query($code: String, $f: [Int]) { reportData { report(code: $code) {
      dps: rankings(fightIDs: $f)
      hps: rankings(fightIDs: $f, playerMetric: hps)
    } } }`,
    { code: report.code, f: kills },
  );
  const data = r.data?.reportData?.report;
  if (!data) {
    errors.push(`${report.code}: rankings failed: ${r.errors.join("; ") || "no answer"}`);
    return;
  }
  const actorByName = new Map(Object.entries(report.actors).map(([id, a]) => [fold(a.name), Number(id)]));
  const pullById = new Map(report.pulls.map((p) => [p.id, p]));
  for (const p of report.pulls) p.ranks = {};
  for (const metric of ["dps", "hps"] as Metric[]) {
    for (const fight of data[metric]?.data ?? []) {
      const pull = pullById.get(fight.fightID);
      if (!pull) continue;
      for (const [roleKey, group] of Object.entries<Json>(fight.roles ?? {})) {
        const role = ROLE[roleKey];
        if (!role || (role === "healer") !== (metric === "hps")) continue;
        for (const ch of group?.characters ?? []) {
          const actor = actorByName.get(fold(String(ch.name ?? "")));
          if (actor === undefined || typeof ch.rankPercent !== "number") continue;
          pull.ranks[actor] = {
            pct: Math.round(ch.rankPercent * 10) / 10,
            amount: Math.round((ch.amount ?? 0) * 10) / 10,
            metric,
            role,
            spec: String(ch.spec ?? ""),
            ilvl: typeof ch.bracketData === "number" ? ch.bracketData : null,
          };
        }
      }
    }
  }
  report.rankedAt = new Date().toISOString();
}

/** Re-reads only the parses (they move for a few days while new logs come in). */
export async function refreshRanks(wcl: WclClient, report: CachedReport): Promise<string[]> {
  const errors: string[] = [];
  await fetchRanks(wcl, report, errors);
  return errors;
}

/** Reads one report completely. Returns null when its basics can't be read. */
export async function fetchReport(wcl: WclClient, code: string, consumables: Consumables): Promise<{ report: CachedReport | null; errors: string[] }> {
  const errors: string[] = [];
  const base = await wcl.query<Json>(
    `query($code: String) { reportData { report(code: $code) {
      code revision startTime endTime zone { id name }
      masterData { actors(type: "Player") { id name subType } abilities { gameID name } }
      fights(killType: Encounters) { id encounterID name kill size startTime endTime bossPercentage friendlyPlayers }
    } } }`,
    { code },
  );
  const r: Json = base.data?.reportData?.report;
  if (!r) return { report: null, errors: [`${code}: report failed: ${base.errors.join("; ") || "no answer"}`] };

  const abilityNames = new Map<number, string>((r.masterData?.abilities ?? []).map((a: Json) => [a.gameID, a.name]));
  const report: CachedReport = {
    code,
    revision: r.revision ?? null,
    start: r.startTime,
    end: r.endTime,
    zone: r.zone?.id ?? null,
    zoneName: r.zone?.name ?? null,
    fetchedAt: new Date().toISOString(),
    rankedAt: null,
    castIds: [],
    actors: {},
    names: {},
    bosses: {},
    pulls: [],
  };
  for (const a of r.masterData?.actors ?? []) {
    if (a.subType && a.subType !== "Unknown") report.actors[a.id] = { name: a.name, cls: a.subType };
  }
  for (const f of r.fights ?? []) {
    if (!f.encounterID) continue;
    report.bosses[f.encounterID] = f.name;
    report.pulls.push({
      id: f.id,
      boss: f.encounterID,
      kill: Boolean(f.kill),
      start: f.startTime,
      end: f.endTime,
      bossPct: typeof f.bossPercentage === "number" ? Math.round(f.bossPercentage * 10) / 10 : null,
      size: f.size ?? null,
      players: (f.friendlyPlayers ?? []).filter((id: number) => report.actors[id]),
      ranks: {},
      auras: {},
      weapon: {},
      ilvl: {},
      casts: {},
      deaths: {},
    });
  }
  const pullIds = report.pulls.map((p) => p.id);
  if (!pullIds.length) return { report, errors };
  const pullById = new Map(report.pulls.map((p) => [p.id, p]));
  const keepName = (id: number) => {
    const name = abilityNames.get(id);
    if (name) report.names[id] = name;
  };

  // Parses
  await fetchRanks(wcl, report, errors);

  // Buffs, weapon enchants and item level at each pull
  const infos = await allEvents(wcl, code, "dataType: CombatantInfo", { f: pullIds }, errors);
  for (const e of infos) {
    const pull = pullById.get(e.fight);
    if (!pull || !report.actors[e.sourceID]) continue;
    const auras: number[] = [...new Set<number>((e.auras ?? []).map((a: Json) => a.ability).filter(Boolean))];
    pull.auras[e.sourceID] = auras;
    // Names of every buff, so a pattern added later to config/consumables.json also applies to old raids
    for (const a of e.auras ?? []) {
      const name = a.name ?? abilityNames.get(a.ability);
      if (a.ability && name) report.names[a.ability] = name;
    }
    const gear: Json[] = e.gear ?? [];
    const temp = [gear[15]?.temporaryEnchant, gear[16]?.temporaryEnchant].map(Number).filter((x) => x > 0);
    if (temp.length) pull.weapon[e.sourceID] = temp;
    // Average item level without shirt (3) and tabard (18)
    const levels = gear.filter((g, i) => i !== 3 && i !== 18 && g?.id && g.itemLevel > 1).map((g) => Number(g.itemLevel));
    if (levels.length >= 10) pull.ilvl[e.sourceID] = Math.round((levels.reduce((s, x) => s + x, 0) / levels.length) * 10) / 10;
  }

  // Which consumables were cast (from the config, plus new potions, runes and explosives found by name), and deaths
  const tables = await wcl.query<Json>(
    `query($code: String, $f: [Int]) { reportData { report(code: $code) {
      casts: table(dataType: Casts, fightIDs: $f, viewBy: Ability)
      deaths: table(dataType: Deaths, fightIDs: $f)
    } } }`,
    { code, f: pullIds },
  );
  const t = tables.data?.reportData?.report;
  if (!t) errors.push(`${code}: casts and deaths tables failed: ${tables.errors.join("; ") || "no answer"}`);
  const castIds = new Set(consumables.castIds());
  for (const c of t?.casts?.data?.entries ?? []) {
    if (c?.guid && c.name && consumables.isCastConsumable(c.name)) castIds.add(Number(c.guid));
  }
  report.castIds = [...castIds].sort((a, b) => a - b);
  const deaths: Json[] = [...(t?.deaths?.data?.entries ?? [])].sort((a, b) => a.timestamp - b.timestamp);
  const actorByName = new Map(Object.entries(report.actors).map(([id, a]) => [fold(a.name), Number(id)]));
  for (const d of deaths) {
    const pull = pullById.get(d.fight);
    const actor = report.actors[d.id] ? Number(d.id) : actorByName.get(fold(String(d.name ?? "")));
    if (!pull || actor === undefined || pull.deaths[actor]) continue;
    pull.deaths[actor] = { t: Math.max(0, d.timestamp - pull.start), by: d.killingBlow?.name ?? null };
  }

  if (report.castIds.length) {
    const casts = await allEvents(wcl, code, "dataType: Casts, hostilityType: Friendlies, filterExpression: $x", { f: pullIds, x: `ability.id in (${report.castIds.join(", ")})` }, errors);
    for (const c of casts) {
      if (c.type !== "cast") continue;
      const pull = pullById.get(c.fight);
      if (!pull || !report.actors[c.sourceID]) continue;
      const mine = (pull.casts[c.sourceID] ??= {});
      mine[c.abilityGameID] = (mine[c.abilityGameID] ?? 0) + 1;
      keepName(c.abilityGameID);
    }
  }
  for (const id of report.castIds) keepName(id);
  return { report, errors };
}
