/**
 * Warcraft Logs guild spike: what the guild's own WoW Forever logs contain, before we build the
 * Performance page (parses, progress, consumables, deaths, attendance).
 *
 * - schema check of the fields we plan to use (introspection)
 * - finds the guild: WCL_GUILD_URL / WCL_GUILD_ID, else its name on each EU server
 * - lists its reports since the raids opened (9 Dec 2026)
 * - on the latest report with a boss kill: players (matched with our roster), rankings (parses),
 *   buffs at pull (flasks, elixirs, food, world buffs), weapon oils and stones, casts of potions and
 *   runes, deaths, player details, attendance, and one character's zone rankings
 *
 * The repository is public and so is this job's log: player names, report titles and uploaders are
 * never printed. Only counts, field shapes and game data (zones, bosses, servers, spells, buffs).
 *
 * Run: npm run wcl-guild-spike   (needs WCL_CLIENT_ID / WCL_CLIENT_SECRET)
 * Env: WCL_GUILD_URL or WCL_GUILD_ID (optional), WCL_REPORT (optional report code)
 */
import { appendFile, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { WclClient, type WclRateLimit } from "../sync/wcl.js";

type Json = any; // raw, unknown API shapes: exploring is the point of this script

const ROOT = path.resolve(import.meta.dirname, "..");
const RAIDS_OPENED = Date.UTC(2026, 11, 9);
const sections: { title: string; body: string }[] = [];
const costs: string[] = [];

function report(title: string, body: string) {
  sections.push({ title, body });
  console.log(`\n=== ${title} ===\n${body}`);
}

/** Compact field tree (types only, never values): key -> type, arrays show their length and first element. */
function shape(v: Json, depth = 3, indent = ""): string {
  if (v === null || v === undefined) return "null";
  if (Array.isArray(v)) return v.length ? `[${v.length}] of ${shape(v[0], depth, indent)}` : "[]";
  if (typeof v !== "object") return typeof v;
  if (depth === 0) return "{...}";
  const keys = Object.keys(v);
  if (!keys.length) return "{}";
  return "{\n" + keys.map((k) => `${indent}  ${k}: ${shape(v[k], depth - 1, indent + "  ")}`).join("\n") + `\n${indent}}`;
}

const fold = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
const day = (ms: number) => new Date(ms).toISOString().slice(0, 16).replace("T", " ");
const mins = (ms: number) => `${Math.round(ms / 60000)} min`;

let lastPoints: WclRateLimit | null = null;
async function step(wcl: WclClient, label: string) {
  const now = await wcl.rateLimit();
  if (now && lastPoints) costs.push(`${label}: ${(now.pointsSpentThisHour - lastPoints.pointsSpentThisHour).toFixed(2)} points`);
  if (now) lastPoints = now;
}

async function q(wcl: WclClient, label: string, query: string, variables: Record<string, unknown> = {}) {
  const r = await wcl.query<Json>(query, variables);
  await step(wcl, label);
  return r;
}

async function main() {
  const wcl = WclClient.fromEnv();
  if (!wcl) {
    report("Missing key", "WCL_CLIENT_ID / WCL_CLIENT_SECRET are not set.");
    return;
  }
  lastPoints = await wcl.rateLimit();
  if (!lastPoints) {
    report("Token or API problem", "No answer to the rate limit query (key opted into the new limits?)");
    return;
  }
  report("Key works", `Points: ${lastPoints.pointsSpentThisHour.toFixed(1)} spent of ${lastPoints.limitPerHour} per hour, reset in ${lastPoints.pointsResetIn} s`);

  const guildCfg = JSON.parse(await readFile(path.join(ROOT, "config/guild.json"), "utf8"));
  // Raiders seen by the site (for name checks); empty when the site has no data yet
  const roster: Json[] = await readFile(path.join(ROOT, "web/public/data/summary.json"), "utf8")
    .then((t) => (JSON.parse(t).raiders ?? []).map((r: Json) => ({ name: String(r.name).split(" ")[0], surname: String(r.name).split(" ").slice(1).join(" ") })))
    .catch(() => []);
  const rosterNames = new Map<string, Json[]>();
  for (const c of roster) rosterNames.set(fold(c.name), [...(rosterNames.get(fold(c.name)) ?? []), c]);
  const rosterSurnames = new Set(roster.map((c) => fold(c.surname)));

  if (process.env.WCL_FOLLOWUP && process.env.WCL_REPORT) {
    await followUp(wcl, process.env.WCL_REPORT.trim(), roster);
    return;
  }

  // 1. Schema of the types we plan to use
  const intro = await q(wcl, "schema", `query {
    report: __type(name: "Report") { fields { name args { name } } }
    reportData: __type(name: "ReportData") { fields { name args { name } } }
    guild: __type(name: "Guild") { fields { name args { name } } }
    character: __type(name: "Character") { fields { name args { name } } }
    attendance: __type(name: "GuildAttendance") { fields { name } }
    region: __type(name: "Region") { fields { name args { name } } }
    eventType: __type(name: "EventDataType") { enumValues { name } }
    tableType: __type(name: "TableDataType") { enumValues { name } }
    metric: __type(name: "ReportRankingMetricType") { enumValues { name } }
    view: __type(name: "ViewType") { enumValues { name } }
  }`);
  const hasField = (t: Json, field: string, arg?: string) => {
    if (!intro.ok) return true; // unknown: try anyway
    const f = (t?.fields ?? []).find((x: Json) => x.name === field);
    return Boolean(f) && (!arg || (f.args ?? []).some((a: Json) => a.name === arg));
  };
  const fieldList = (t: Json) => (t?.fields ?? []).map((f: Json) => (f.args?.length ? `${f.name}(${f.args.map((a: Json) => a.name).join(",")})` : f.name)).join(" ");
  const enumList = (t: Json) => (t?.enumValues ?? []).map((e: Json) => e.name).join(" ");
  const d = intro.data ?? {};
  report("Schema", intro.ok
    ? [
        `Report: ${fieldList(d.report)}`,
        `ReportData: ${fieldList(d.reportData)}`,
        `Guild: ${fieldList(d.guild)}`,
        `GuildAttendance: ${fieldList(d.attendance)}`,
        `Character: ${fieldList(d.character)}`,
        `Region: ${fieldList(d.region)}`,
        `EventDataType: ${enumList(d.eventType)}`,
        `TableDataType: ${enumList(d.tableType)}`,
        `ReportRankingMetricType: ${enumList(d.metric)}`,
        `ViewType: ${enumList(d.view)}`,
      ].join("\n")
    : intro.errors.join("\n"));

  // 2. EU servers (game data)
  const rq = await q(wcl, "regions and servers", `query { worldData { regions { id name slug compactName servers(limit: 100) { total data { id name slug } } } } }`);
  const regions: Json[] = rq.data?.worldData?.regions ?? [];
  const eu = regions.find((r) => /^eu$/i.test(r.slug) || /^eu$/i.test(r.compactName) || /europe/i.test(r.name));
  const euServers: Json[] = eu?.servers?.data ?? [];
  report("Regions and EU servers", rq.ok
    ? [
        regions.map((r) => `${r.id} ${r.name} (${r.slug}/${r.compactName}): ${r.servers?.total ?? "?"} servers`).join("\n"),
        `EU servers: ${euServers.map((s) => `${s.id} ${s.name}=${s.slug}`).join(" | ")}`,
      ].join("\n")
    : rq.errors.join("\n"));

  // 3. The guild
  const guildFields = "id name faction { name } server { id name slug region { slug } }";
  let guild: Json = null;
  const how: string[] = [];
  const url = process.env.WCL_GUILD_URL?.trim() ?? "";
  const idFromUrl = url.match(/\/guild\/(?:[a-z-]+\/)?(\d+)(?:[/?#]|$)/)?.[1];
  const guildId = Number(process.env.WCL_GUILD_ID || idFromUrl || 0);
  const named = url.match(/\/guild\/([a-z]{2})\/([^/?#]+)\/([^/?#]+)/i);
  if (guildId) {
    const g = await q(wcl, "guild by id", `query($id: Int) { guildData { guild(id: $id) { ${guildFields} } } }`, { id: guildId });
    guild = g.data?.guildData?.guild ?? null;
    how.push(`by id ${guildId}: ${guild ? "found" : g.errors.join("; ") || "not found"}`);
  } else if (named) {
    const g = await q(wcl, "guild by url", `query($n: String, $s: String, $r: String) { guildData { guild(name: $n, serverSlug: $s, serverRegion: $r) { ${guildFields} } } }`,
      { n: fold(decodeURIComponent(named[3])) === fold(guildCfg.guildName) ? guildCfg.guildName : decodeURIComponent(named[3]).replace(/\+/g, " "), s: decodeURIComponent(named[2]), r: named[1].toUpperCase() });
    guild = g.data?.guildData?.guild ?? null;
    how.push(`by url (server ${named[2]}): ${guild ? "found" : g.errors.join("; ") || "not found"}`);
  }
  if (!guild && euServers.length) {
    // One query with an alias per server
    const servers = euServers.slice(0, 40);
    const body = servers.map((s, i) => `g${i}: guild(name: $n, serverSlug: "${String(s.slug).replace(/"/g, "")}", serverRegion: "EU") { ${guildFields} }`).join("\n");
    const g = await q(wcl, "guild by name on each EU server", `query($n: String) { guildData { ${body} } }`, { n: guildCfg.guildName });
    const hits = Object.values(g.data?.guildData ?? {}).filter(Boolean) as Json[];
    how.push(`by name "${guildCfg.guildName}" on ${servers.length} EU servers: ${hits.length} found${g.errors.length ? ` (errors: ${g.errors.slice(0, 3).join("; ")})` : ""}`);
    if (hits.length) how.push(...hits.map((h) => `  ${h.id} on ${h.server?.name}=${h.server?.slug} (${h.faction?.name ?? "?"})`));
    guild = hits[0] ?? null;
  }
  report("Guild", [
    ...how,
    guild ? `Using guild ${guild.id}, server ${guild.server?.name}=${guild.server?.slug} (${guild.server?.region?.slug}), faction ${guild.faction?.name}\nLink: ${wcl.site}/guild/id/${guild.id}` : "Guild not found: we need the guild's Warcraft Logs link (WCL_GUILD_URL).",
  ].join("\n"));

  // 4. Its reports since the raids opened
  let code = process.env.WCL_REPORT?.trim() ?? "";
  if (guild) {
    const reps = await q(wcl, "guild reports", `query($id: Int, $start: Float) { reportData { reports(guildID: $id, startTime: $start, limit: 100) {
      total has_more_pages
      data { code startTime endTime ${hasField(d.report, "visibility") ? "visibility" : ""} zone { id name } fights(killType: Encounters) { id encounterID kill size } }
    } } }`, { id: guild.id, start: RAIDS_OPENED });
    const list: Json[] = reps.data?.reportData?.reports?.data ?? [];
    report(`Reports since ${day(RAIDS_OPENED).slice(0, 10)}`, reps.ok
      ? [
          `total ${reps.data.reportData.reports.total}, more pages: ${reps.data.reportData.reports.has_more_pages}`,
          ...list.map((r) => {
            const f: Json[] = r.fights ?? [];
            return `${r.code} ${day(r.startTime)} ${mins(r.endTime - r.startTime)} ${r.zone?.name ?? "no zone"} [${r.visibility ?? "?"}]: ${f.length} boss pulls, ${f.filter((x) => x.kill).length} kills, sizes ${[...new Set(f.map((x) => x.size))].join("/")}`;
          }),
        ].join("\n")
      : reps.errors.join("\n"));
    if (!code) code = list.find((r) => (r.fights ?? []).some((f: Json) => f.kill))?.code ?? "";
  }
  if (!code) {
    report("Stop", "No report with a boss kill to look at.");
    return;
  }

  // 5. One report: players, fights
  const rep = await q(wcl, "report players and fights", `query($code: String) { reportData { report(code: $code) {
    code startTime endTime zone { id name }
    masterData { actors(type: "Player") { id name server subType } }
    fights { id encounterID name kill size difficulty startTime endTime friendlyPlayers averageItemLevel }
  } } }`, { code });
  const r: Json = rep.data?.reportData?.report;
  if (!r) {
    report(`Report ${code}`, rep.errors.join("\n") || "no data");
    return;
  }
  const actors: Json[] = r.masterData?.actors ?? [];
  const fights: Json[] = r.fights ?? [];
  const bossFights = fights.filter((f) => f.encounterID);
  const kills = bossFights.filter((f) => f.kill);
  const byName = actors.filter((a) => rosterNames.has(fold(a.name ?? "")));
  const serverIsSurname = actors.filter((a) => a.server && rosterSurnames.has(fold(a.server)));
  const servers = [...new Set(actors.map((a) => a.server ?? "(none)"))];
  const euSlugs = new Set(euServers.flatMap((s) => [fold(s.name), fold(s.slug)]));
  const dashNames = actors.filter((a) => String(a.name).includes("-")).length;
  report(`Report ${code}: players and fights`, [
    `${r.zone?.name}, ${day(r.startTime)}, ${mins(r.endTime - r.startTime)}`,
    `players: ${actors.length}; names in our roster: ${byName.length}; names with a dash: ${dashNames}`,
    `server field equals a roster surname: ${serverIsSurname.length}`,
    `distinct server values: ${servers.length}; ${servers.every((s) => s === "(none)" || euSlugs.has(fold(s))) ? `all are EU servers: ${servers.join(", ")}` : `${servers.filter((s) => euSlugs.has(fold(s))).join(", ") || "none"} are EU servers, the others are not printed`}`,
    `classes: ${Object.entries(actors.reduce((m: Record<string, number>, a) => ((m[a.subType] = (m[a.subType] ?? 0) + 1), m), {})).map(([k, v]) => `${k} ${v}`).join(", ")}`,
    `fights: ${fights.length} (${bossFights.length} boss pulls, ${kills.length} kills)`,
    ...bossFights.map((f) => `  #${f.id} ${f.encounterID} ${f.name} ${f.kill ? "KILL" : "wipe"} size ${f.size} diff ${f.difficulty} ${mins(f.endTime - f.startTime)} players ${f.friendlyPlayers?.length ?? "?"} avg ilvl ${f.averageItemLevel?.toFixed?.(1) ?? "?"}`),
  ].join("\n"));
  const killIds = kills.map((f) => f.id);
  const firstKill = kills[0]?.id;
  const actorById = new Map(actors.map((a) => [a.id, a]));

  // 6. Rankings (parses) of the report's kills
  const rankLines: string[] = [];
  for (const key of ["default", "dps", "hps"]) {
    const rk = await q(wcl, `report rankings (${key})`, `query($code: String, $f: [Int]) { reportData { report(code: $code) {
      rankings(fightIDs: $f${key === "default" ? "" : `, playerMetric: ${key}`})
    } } }`, { code, f: killIds });
    const data: Json[] = rk.data?.reportData?.report?.rankings?.data ?? [];
    rankLines.push(`--- ${key}: ${rk.ok ? `${data.length} fights ranked` : `errors: ${rk.errors.join("; ")}`}`);
    if (key === "default" && data[0]) rankLines.push(`shape of one fight: ${shape(data[0], 5)}`);
    for (const fight of data) {
      const roles = fight.roles ?? {};
      const parts = Object.entries(roles).map(([role, v]: [string, Json]) => {
        const chars: Json[] = v?.characters ?? [];
        const pct = chars.map((c) => c.rankPercent).filter((x) => typeof x === "number").sort((a, b) => a - b);
        const inRoster = chars.filter((c) => rosterNames.has(fold(c.name ?? ""))).length;
        return `${role} ${chars.length} (in roster ${inRoster}, rankPercent ${pct.length ? `${pct[0]}..${pct[Math.floor(pct.length / 2)]}..${pct[pct.length - 1]}` : "none"})`;
      });
      rankLines.push(`  fight ${fight.fightID} ${fight.encounter?.name ?? ""} size ${fight.size} kill ${fight.kill}: ${parts.join("; ")}`);
    }
  }
  report("Rankings (parses)", rankLines.join("\n"));

  // 7. Buffs and weapon enchants at the pull (combatantinfo)
  if (firstKill) {
    const ci = await q(wcl, "combatantinfo events (one kill)", `query($code: String, $f: [Int]) { reportData { report(code: $code) {
      events(dataType: CombatantInfo, fightIDs: $f, limit: 10000) { data nextPageTimestamp }
      masterData { abilities { gameID name icon type } }
    } } }`, { code, f: [firstKill] });
    const events: Json[] = ci.data?.reportData?.report?.events?.data ?? [];
    const abilities = new Map<number, Json>((ci.data?.reportData?.report?.masterData?.abilities ?? []).map((a: Json) => [a.gameID, a]));
    const auraCount = new Map<number, { n: number; name: string }>();
    const tempEnchants = new Map<string, number>();
    let withAuras = 0;
    for (const e of events) {
      const auras: Json[] = e.auras ?? [];
      if (auras.length) withAuras++;
      for (const id of new Set(auras.map((a) => a.ability))) {
        const name = auras.find((a) => a.ability === id)?.name ?? abilities.get(id)?.name ?? "?";
        const cur = auraCount.get(id) ?? { n: 0, name };
        cur.n++;
        auraCount.set(id, cur);
      }
      for (const [i, g] of (e.gear ?? []).entries()) {
        if (g?.temporaryEnchant) tempEnchants.set(`slot ${i} enchant ${g.temporaryEnchant}`, (tempEnchants.get(`slot ${i} enchant ${g.temporaryEnchant}`) ?? 0) + 1);
      }
    }
    const first = events[0] ? { ...events[0] } : null;
    report(`Buffs at pull: fight ${firstKill}`, ci.ok
      ? [
          `${events.length} combatantinfo events, ${withAuras} with auras, next page ${ci.data.reportData.report.events.nextPageTimestamp ?? "none"}`,
          `event shape: ${shape(first, 3)}`,
          `auras (ability id, name: players with it):`,
          ...[...auraCount.entries()].sort((a, b) => b[1].n - a[1].n).map(([id, v]) => `  ${id} ${v.name}: ${v.n}`),
        ].join("\n")
      : ci.errors.join("\n"));
    report(`Weapon enchants at pull: fight ${firstKill}`, [...tempEnchants.entries()].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k}: ${n}`).join("\n") || "no temporary enchants seen");

    // 8. Buffs table, casts by ability, deaths, player details: one query each, so one failure doesn't hide the others
    const one = async (label: string, field: string) => {
      const res = await q(wcl, label, `query($code: String, $f: [Int]) { reportData { report(code: $code) { x: ${field} } } }`, { code, f: [firstKill] });
      return { value: res.data?.reportData?.report?.x ?? null, errors: res.errors };
    };
    const buffs = await one("buffs table", "table(dataType: Buffs, fightIDs: $f)");
    const buffAuras: Json[] = buffs.value?.data?.auras ?? [];
    report("Buffs table", buffs.value
      ? [
          `shape: ${shape(buffs.value, 3)}`,
          `${buffAuras.length} auras: ${buffAuras.map((a) => `${a.guid} ${a.name} (uses ${a.totalUses}, uptime ${Math.round((a.totalUptime ?? 0) / 1000)} s)`).join(" | ")}`,
        ].join("\n")
      : buffs.errors.join("\n") || "no data");
    const viewBy = hasField(d.report, "table", "viewBy") ? ", viewBy: Ability" : "";
    const castsT = await one("casts table by ability", `table(dataType: Casts, fightIDs: $f${viewBy})`);
    const castEntries: Json[] = castsT.value?.data?.entries ?? [];
    const consumableLike = /potion|rune|elixir|flask|sapper|dynamite|grenade|bomb|explosive|healthstone|juju|scroll|oil|stone|tea|drink|restore|rejuven|invulnerab|free action|nightmare seed|whipper|noggenfogger|mighty rage|great rage|flacon|élixir|sapeur|bombe|huile|pierre|bière|rhum/i;
    const consumableCasts = castEntries.filter((c) => consumableLike.test(c.name ?? ""));
    report("Casts by ability (consumable-looking)", castsT.value
      ? [
          `viewBy Ability: ${viewBy ? "yes" : "not in schema"}; shape: ${shape(castsT.value, 3)}`,
          `${castEntries.length} entries; consumable-looking:`,
          ...consumableCasts.map((c) => `  ${c.guid} ${c.name}: ${c.total ?? c.hitCount ?? "?"} casts (type ${c.type})`),
        ].join("\n")
      : castsT.errors.join("\n") || "no data");
    const deathsT = await one("deaths table", "table(dataType: Deaths, fightIDs: $f)");
    const details = await one("player details", "playerDetails(fightIDs: $f)");
    report("Deaths and player details", [
      deathsT.value ? `deaths shape: ${shape(deathsT.value, 4)}\ndeaths: ${(deathsT.value?.data?.entries ?? []).length}` : `deaths: ${deathsT.errors.join("; ") || "no data"}`,
      details.value ? `playerDetails shape: ${shape(details.value, 5)}` : `playerDetails: ${details.errors.join("; ") || "no data"}`,
    ].join("\n"));

    // 9. Consumable casts over every kill in one events query (filter by ability name)
    const ids = consumableCasts.map((c) => Number(c.guid)).filter(Boolean);
    const filter = `ability.id in (${(ids.length ? ids : [17531, 17534, 16666, 27869]).join(", ")})`;
    const ev = await q(wcl, "cast events filtered (all kills)", `query($code: String, $f: [Int], $x: String) { reportData { report(code: $code) {
      events(dataType: Casts, fightIDs: $f, hostilityType: Friendlies, filterExpression: $x, limit: 10000) { data nextPageTimestamp }
    } } }`, { code, f: killIds, x: filter });
    const casts: Json[] = ev.data?.reportData?.report?.events?.data ?? [];
    const castBy = new Map<string, number>();
    for (const c of casts) castBy.set(`${c.abilityGameID}`, (castBy.get(`${c.abilityGameID}`) ?? 0) + 1);
    const inRoster = new Set(casts.map((c) => c.sourceID).filter((id) => rosterNames.has(fold(actorById.get(id)?.name ?? ""))));
    report("Cast events with a filter expression", ev.ok
      ? [
          `filter: ${filter}`,
          `${casts.length} events from ${new Set(casts.map((c) => c.sourceID)).size} players (${inRoster.size} in roster), next page ${ev.data.reportData.report.events.nextPageTimestamp ?? "none"}`,
          `event shape: ${shape(casts[0], 2)}`,
          `by ability id: ${[...castBy.entries()].map(([k, n]) => `${k}: ${n}`).join(", ")}`,
        ].join("\n")
      : ev.errors.join("\n"));
  }

  // 10. Attendance and one character's zone rankings
  const extra: string[] = [];
  if (guild) {
    const at = await q(wcl, "guild attendance", `query($id: Int) { guildData { guild(id: $id) { attendance(limit: 3) { total data { code startTime zone { id name } players { name type presence } } } } } }`, { id: guild.id });
    const att: Json = at.data?.guildData?.guild?.attendance;
    extra.push(at.ok ? `attendance shape: ${shape(att, 4)}\nattendance: total ${att?.total}, players per report ${(att?.data ?? []).map((x: Json) => x.players?.length).join(", ")}; presence values ${[...new Set((att?.data ?? []).flatMap((x: Json) => (x.players ?? []).map((p: Json) => p.presence)))].join(",")}` : `attendance: ${at.errors.join("; ")}`);
  }
  const member = actors.find((a) => rosterNames.has(fold(a.name ?? "")) && a.server);
  if (member) {
    const server = euServers.find((s) => fold(s.name) === fold(member.server) || fold(s.slug) === fold(member.server));
    const slug = server?.slug ?? fold(member.server).replace(/[^a-z0-9]+/g, "-");
    const ch = await q(wcl, "character zone rankings", `query($n: String, $s: String, $z: Int) { characterData { character(name: $n, serverSlug: $s, serverRegion: "EU") {
      id zoneRankings(zoneID: $z)
    } } }`, { n: member.name, s: slug, z: r.zone?.id });
    const zr: Json = ch.data?.characterData?.character?.zoneRankings;
    extra.push(ch.ok
      ? `character found: ${Boolean(ch.data?.characterData?.character)}; zoneRankings shape: ${shape(zr, 4)}`
      : `character zone rankings: ${ch.errors.join("; ")}`);
  } else {
    extra.push("No roster member with a server in this report: character rankings not tried.");
  }
  report("Attendance and character rankings", extra.join("\n"));
}

/** Second pass: how names look (to match them with the roster), what each ranking metric means, deaths, potions. */
async function followUp(wcl: WclClient, code: string, roster: Json[]) {
  const rep = await q(wcl, "report players and fights", `query($code: String) { reportData { report(code: $code) {
    masterData { actors(type: "Player") { id name server subType } }
    fights { id encounterID kill }
  } } }`, { code });
  const r: Json = rep.data?.reportData?.report;
  if (!r) {
    report(`Report ${code}`, rep.errors.join("\n") || "no data");
    return;
  }
  const actors: Json[] = (r.masterData?.actors ?? []).filter((a: Json) => a.subType !== "Unknown");
  const names = actors.map((a) => String(a.name ?? ""));
  const sets = {
    "first name": new Set(roster.map((c) => fold(c.name))),
    "first name + space + surname": new Set(roster.map((c) => fold(`${c.name} ${c.surname}`))),
    "first name + dash + surname": new Set(roster.map((c) => fold(`${c.name}-${c.surname}`))),
    "first name + surname, no space": new Set(roster.map((c) => fold(`${c.name}${c.surname}`))),
    surname: new Set(roster.map((c) => fold(c.surname))),
  };
  const lengths = names.map((n) => n.length).sort((a, b) => a - b);
  const words = names.map((n) => n.trim().split(/\s+/).length);
  const firstWord = new Set(roster.map((c) => fold(c.name)));
  report("Name format", [
    `${actors.length} players (Unknown left out)`,
    `lengths ${lengths[0]}..${lengths[Math.floor(lengths.length / 2)]}..${lengths[lengths.length - 1]}; words per name: ${[...new Set(words)].join(",")}; with a space ${names.filter((n) => n.includes(" ")).length}; with a dash ${names.filter((n) => n.includes("-")).length}; non-ASCII ${names.filter((n) => /[^\x00-\x7f]/.test(n)).length}`,
    ...Object.entries(sets).map(([k, set]) => `matches by ${k}: ${names.filter((n) => set.has(fold(n))).length}`),
    `first word is a roster first name: ${names.filter((n) => firstWord.has(fold(n.split(/\s+/)[0]))).length}`,
    `roster surnames that appear anywhere in a name: ${names.filter((n) => roster.some((c) => fold(n).includes(fold(c.surname)))).length}`,
  ].join("\n"));

  // What can Warcraft Logs tell about one of these characters by name?
  const someone = actors[0];
  if (someone) {
    const ch = await q(wcl, "character by name", `query($n: String, $s: String) { characterData { character(name: $n, serverSlug: $s, serverRegion: "EU") {
      id canonicalID classID level faction { name } guildRank guilds { id } hidden claimed
    } } }`, { n: someone.name, s: String(someone.server ?? "normal").toLowerCase() });
    const c: Json = ch.data?.characterData?.character;
    report("Character lookup by name", ch.ok ? `found: ${Boolean(c)}; ${c ? `level ${c.level}, class ${c.classID}, in guild 838091: ${(c.guilds ?? []).some((g: Json) => g.id === 838091)}, hidden ${c.hidden}, claimed ${c.claimed}, canonicalID set: ${c.canonicalID != null}` : ""}` : ch.errors.join("; "));
  }

  const kills: number[] = (r.fights ?? []).filter((f: Json) => f.encounterID && f.kill).map((f: Json) => f.id);
  const wipes: number[] = (r.fights ?? []).filter((f: Json) => f.encounterID && !f.kill).map((f: Json) => f.id);
  const median = (xs: number[]) => (xs.length ? [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)] : null);

  // Ranking metrics on one fight: what "default" means per role, and what one fight costs
  const metricLines: string[] = [];
  for (const metric of ["default", "hps"]) {
    const rk = await q(wcl, `rankings ${metric}, one fight`, `query($code: String, $f: [Int]) { reportData { report(code: $code) {
      rankings(fightIDs: $f${metric === "default" ? "" : `, playerMetric: ${metric}`})
    } } }`, { code, f: kills.slice(0, 1) });
    const fight: Json = rk.data?.reportData?.report?.rankings?.data?.[0];
    metricLines.push(`${metric}: ${rk.ok ? Object.entries(fight?.roles ?? {}).map(([role, v]: [string, Json]) => `${role} median amount ${median((v.characters ?? []).map((c: Json) => c.amount))}, median rankPercent ${median((v.characters ?? []).map((c: Json) => c.rankPercent))}, ranks ${(v.characters ?? []).slice(0, 3).map((c: Json) => c.rank).join("/")}, totalParses ${median((v.characters ?? []).map((c: Json) => c.totalParses))}`).join("; ") : rk.errors.join("; ")}`);
  }
  report("Ranking metrics on one fight", metricLines.join("\n"));

  // Deaths on wipes, potions and healthstones over all kills, combatantinfo over all kills
  const one = async (label: string, field: string, f: number[]) => {
    const res = await q(wcl, label, `query($code: String, $f: [Int]) { reportData { report(code: $code) { x: ${field} } } }`, { code, f });
    return { value: res.data?.reportData?.report?.x ?? null, errors: res.errors };
  };
  const deaths = await one("deaths table, all boss pulls", "table(dataType: Deaths, fightIDs: $f)", [...kills, ...wipes]);
  const entries: Json[] = deaths.value?.data?.entries ?? [];
  report("Deaths", deaths.value ? `${entries.length} deaths over ${kills.length + wipes.length} pulls\nshape: ${shape(entries[0] ?? null, 4)}` : deaths.errors.join("; "));
  const details = await one("player details, all kills", "playerDetails(fightIDs: $f)", kills);
  const pd: Json = details.value?.data?.playerDetails ?? {};
  const all: Json[] = [...(pd.tanks ?? []), ...(pd.healers ?? []), ...(pd.dps ?? [])];
  report("Potions and healthstones (player details, all kills)", details.value
    ? `${all.length} players; potionUse: ${all.filter((p) => p.potionUse > 0).length} used some, total ${all.reduce((t, p) => t + (p.potionUse ?? 0), 0)}, max ${Math.max(0, ...all.map((p) => p.potionUse ?? 0))}; healthstoneUse total ${all.reduce((t, p) => t + (p.healthstoneUse ?? 0), 0)}; specs per player ${[...new Set(all.map((p) => (p.specs ?? []).length))].join(",")}`
    : details.errors.join("; "));
  const ci = await one("combatantinfo, all kills", "events(dataType: CombatantInfo, fightIDs: $f, limit: 10000) { data nextPageTimestamp }", kills);
  const ev: Json[] = ci.value?.data ?? [];
  report("Combatantinfo over all kills", ci.value ? `${ev.length} events, next page ${ci.value.nextPageTimestamp ?? "none"}, with permanent enchants on chest: ${ev.filter((e) => e.gear?.[4]?.permanentEnchant).length}` : ci.errors.join("; "));
}

function esc(s: string, title = false) {
  let out = s.replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A");
  if (title) out = out.replace(/:/g, "%3A").replace(/,/g, "%2C");
  return out;
}

main()
  .catch((err) => report("Spike crashed", String((err as Error)?.stack ?? err)))
  .finally(async () => {
    report("Points per step", costs.join("\n") || "unknown");
    // Annotations: GitHub keeps about 10 per step and long messages get cut, so sections are split in
    // parts of 4000 characters; this step prints the first 10, the workflow's next steps print the rest.
    const notices: string[] = [];
    for (const s of sections) {
      const parts = Math.ceil(s.body.length / 4000) || 1;
      for (let i = 0; i < parts; i++) {
        notices.push(`::notice title=${esc(parts > 1 ? `${s.title} (${i + 1}/${parts})` : s.title, true)}::${esc(s.body.slice(i * 4000, (i + 1) * 4000))}`);
      }
    }
    await writeFile(path.join(ROOT, "spike-notices.json"), JSON.stringify(notices));
    for (const n of notices.slice(0, 10)) console.log(n);
    const md = sections.map((s) => `### ${s.title}\n\n\`\`\`\n${s.body}\n\`\`\``).join("\n\n");
    if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, md + "\n");
  });
