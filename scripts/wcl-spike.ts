/**
 * Warcraft Logs spike: checks what the WoW Forever logs API really returns.
 *
 * - gets a token and reads the points budget
 * - lists classes / spec slugs and the Forever zones with their encounters
 * - fetches one page of rankings with gear (includeCombatantInfo) and reports its shape
 *
 * Results go to the job log, the run summary and the run's annotations. Player names are never
 * printed: the report only shows field names, counts and item ids.
 *
 * Run: npm run wcl-spike   (needs WCL_CLIENT_ID / WCL_CLIENT_SECRET)
 * Env: WCL_ZONE (default 3002), WCL_CLASS (default Warrior), WCL_SPEC (default Fury)
 */
import { appendFile } from "node:fs/promises";
import { WclClient, type WclRateLimit } from "../sync/wcl.js";

type Json = any; // raw, unknown API shapes: exploring is the point of this script

const zoneId = Number(process.env.WCL_ZONE || 3002);
const className = process.env.WCL_CLASS || "Warrior";
const specName = process.env.WCL_SPEC || "Fury";
const sections: { title: string; body: string }[] = [];

function report(title: string, body: string) {
  sections.push({ title, body });
  console.log(`\n=== ${title} ===\n${body}`);
}

/** Compact field tree: key -> type, arrays show their length and first element. */
function shape(v: Json, depth = 3, indent = ""): string {
  if (v === null || v === undefined) return "null";
  if (Array.isArray(v)) return v.length ? `[${v.length}] of ${shape(v[0], depth, indent)}` : "[]";
  if (typeof v !== "object") return typeof v;
  if (depth === 0) return "{...}";
  const keys = Object.keys(v);
  if (!keys.length) return "{}";
  return "{\n" + keys.map((k) => `${indent}  ${k}: ${shape(v[k], depth - 1, indent + "  ")}`).join("\n") + `\n${indent}}`;
}

const PRIVATE_KEYS = new Set(["name", "server", "guild", "report", "guildName", "serverName"]);

/** Ranking entry with anything that names a player, guild, server or report removed. */
function anonymous(r: Json): Json {
  const out: Json = {};
  for (const [k, v] of Object.entries(r ?? {})) out[k] = PRIVATE_KEYS.has(k) ? `<${typeof v} hidden>` : v;
  return out;
}

async function points(wcl: WclClient, label: string, before?: WclRateLimit | null) {
  const now = await wcl.rateLimit();
  if (!now) return null;
  const used = before ? ` (this step: ${now.pointsSpentThisHour - before.pointsSpentThisHour} points)` : "";
  console.log(`points after ${label}: ${now.pointsSpentThisHour}/${now.limitPerHour}${used}`);
  return now;
}

async function main() {
  const wcl = WclClient.fromEnv();
  if (!wcl) {
    report("Missing key", "WCL_CLIENT_ID / WCL_CLIENT_SECRET are not set: add them as GitHub Actions secrets.");
    return;
  }

  const start = await wcl.rateLimit();
  if (!start) {
    const r = await wcl.query("query { rateLimitData { limitPerHour } }");
    report("Token or API problem", `${r.errors.join("\n") || `HTTP ${r.status}`}\ntoken from: ${wcl.tokenUrl || "none"}`);
    report("Diagnosis", await diagnose());
    return;
  }
  report("Key works", `Token from ${wcl.tokenUrl}\nAPI ${wcl.site}/api/v2/client\nPoints: ${start.pointsSpentThisHour} spent of ${start.limitPerHour} per hour, reset in ${start.pointsResetIn} s`);

  // Classes and spec slugs, used as className / specName in rankings
  const gd = await wcl.query<Json>("query { gameData { classes { id name slug specs { id name slug } } } }");
  const classes: Json[] = gd.data?.gameData?.classes ?? [];
  report(
    "Classes and specs (name = slug)",
    gd.ok
      ? classes.map((c) => `${c.id} ${c.name}=${c.slug}: ${(c.specs ?? []).map((s: Json) => `${s.name}=${s.slug}`).join(", ")}`).join("\n")
      : gd.errors.join("\n"),
  );

  // Zones of this site with their encounters
  const zq = await wcl.query<Json>(`query {
    worldData { zones {
      id name frozen
      expansion { id name }
      encounters { id name journalID }
      difficulties { id name sizes }
      partitions { id name compactName default }
    } }
  }`);
  const zones: Json[] = zq.data?.worldData?.zones ?? [];
  report(
    "Zones",
    zq.ok
      ? zones.map((z) =>
          `${z.id} ${z.name} (exp ${z.expansion?.id} ${z.expansion?.name}${z.frozen ? ", frozen" : ""})\n` +
          `  encounters: ${(z.encounters ?? []).map((e: Json) => `${e.id} ${e.name}`).join(" | ")}\n` +
          `  difficulties: ${(z.difficulties ?? []).map((d: Json) => `${d.id} ${d.name} [${(d.sizes ?? []).join(",")}]`).join(" | ")}\n` +
          `  partitions: ${(z.partitions ?? []).map((p: Json) => `${p.id} ${p.compactName ?? p.name}${p.default ? "*" : ""}`).join(" | ")}`,
        ).join("\n")
      : zq.errors.join("\n"),
  );

  const zone = zones.find((z) => z.id === zoneId);
  const encounters: Json[] = zone?.encounters ?? [];
  const enc = encounters[encounters.length - 1];
  if (!enc) {
    report("Rankings", `Zone ${zoneId} has no encounters in the list above.`);
    return;
  }

  // One page of rankings with gear
  const rankingsQuery = `query($id: Int!, $cls: String, $spec: String, $metric: CharacterRankingMetricType, $info: Boolean) {
    worldData { encounter(id: $id) { id name characterRankings(className: $cls, specName: $spec, metric: $metric, includeCombatantInfo: $info) } }
  }`;
  const before = await points(wcl, "lists");
  const rq = await wcl.query<Json>(rankingsQuery, { id: enc.id, cls: className, spec: specName, info: true });
  const after = await points(wcl, "rankings with gear", before);
  const cr: Json = rq.data?.worldData?.encounter?.characterRankings;
  const rankings: Json[] = cr?.rankings ?? [];
  const first = rankings[0];
  const gear: Json[] = first?.gear ?? [];
  report(
    `Rankings: ${className} ${specName} on ${enc.id} ${enc.name}`,
    [
      rq.ok ? "" : `errors: ${rq.errors.join("; ")}`,
      `cost: ${before && after ? after.pointsSpentThisHour - before.pointsSpentThisHour : "?"} points`,
      `top-level shape: ${shape(cr ? { ...cr, rankings: undefined } : null, 2)}`,
      `rankings: ${rankings.length}`,
      `first ranking shape (names hidden): ${shape(anonymous(first), 2)}`,
      `gear entries: ${gear.length}`,
      ...gear.map((g, i) => `  [${i}] ${JSON.stringify(g)}`),
      `item ids of rankings 2-5 by gear index: ${rankings.slice(1, 5).map((r) => (r.gear ?? []).map((g: Json) => g?.id ?? 0).join(",")).join(" / ")}`,
    ].filter(Boolean).join("\n"),
  );

  // Every spec of the class: how many rankings each slug returns (no gear, cheaper)
  const cls = classes.find((c) => c.slug === className || c.name === className);
  const counts: string[] = [];
  const before2 = await points(wcl, "before counts");
  for (const s of cls?.specs ?? []) {
    const r = await wcl.query<Json>(rankingsQuery, { id: enc.id, cls: cls.slug, spec: s.slug, info: false });
    const n = r.data?.worldData?.encounter?.characterRankings?.rankings?.length;
    counts.push(`${s.slug}: ${r.ok ? n : r.errors.join("; ")}`);
  }
  // A healer with the hps metric
  const hq = await wcl.query<Json>(rankingsQuery, { id: enc.id, cls: "Priest", spec: "Holy", metric: "hps", info: false });
  counts.push(`Priest Holy (hps): ${hq.ok ? hq.data?.worldData?.encounter?.characterRankings?.rankings?.length : hq.errors.join("; ")}`);
  const after2 = await points(wcl, "counts", before2);
  counts.push(`cost of these ${counts.length} queries: ${before2 && after2 ? after2.pointsSpentThisHour - before2.pointsSpentThisHour : "?"} points`);
  report(`Ranking counts per spec on ${enc.name}`, counts.join("\n"));

  report("Requests", `${wcl.requestCount} requests`);
}

/**
 * When the first query fails: try each token URL with each API host and report what answers.
 * Prints statuses, token claim names and error texts, never the key or the token.
 */
async function diagnose(): Promise<string> {
  const id = process.env.WCL_CLIENT_ID?.trim() ?? "";
  const secret = process.env.WCL_CLIENT_SECRET?.trim() ?? "";
  const lines = [`client id length ${id.length}, secret length ${secret.length}`];
  const basic = Buffer.from(`${id}:${secret}`).toString("base64");
  const tokenUrls = ["https://forever.warcraftlogs.com/oauth/token", "https://www.warcraftlogs.com/oauth/token"];
  const apiHosts = ["https://forever.warcraftlogs.com", "https://www.warcraftlogs.com", "https://classic.warcraftlogs.com"];
  for (const tu of tokenUrls) {
    let token = "";
    try {
      const res = await fetch(tu, {
        method: "POST",
        headers: { Authorization: `Basic ${basic}`, "Content-Type": "application/x-www-form-urlencoded" },
        body: "grant_type=client_credentials",
      });
      const text = await res.text();
      let body: Json = null;
      try { body = JSON.parse(text); } catch { /* not JSON */ }
      token = body?.access_token ?? "";
      let claims = "";
      if (token.split(".").length === 3) {
        try {
          const payload = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString("utf8"));
          claims = ` claims: ${Object.keys(payload).join(",")}; scopes: ${JSON.stringify(payload.scopes ?? payload.scope ?? null)}`;
        } catch { /* not a JWT */ }
      }
      lines.push(`${tu}: HTTP ${res.status}, ${res.headers.get("content-type")}, token ${token ? `yes (${body.token_type}, expires_in ${body.expires_in})` : `no: ${text.slice(0, 160).replace(/\s+/g, " ")}`}${claims}`);
    } catch (err) {
      lines.push(`${tu}: ${(err as Error).message}`);
    }
    if (!token) continue;
    for (const host of apiHosts) {
      try {
        const res = await fetch(`${host}/api/v2/client`, {
          method: "POST",
          headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({ query: "query { rateLimitData { limitPerHour pointsSpentThisHour } }" }),
        });
        const text = await res.text();
        lines.push(`  -> ${host}/api/v2/client: HTTP ${res.status}, www-authenticate: ${res.headers.get("www-authenticate") ?? "-"}, body: ${text.slice(0, 200).replace(/\s+/g, " ")}`);
      } catch (err) {
        lines.push(`  -> ${host}/api/v2/client: ${(err as Error).message}`);
      }
    }
  }
  return lines.join("\n");
}

function esc(s: string, title = false) {
  let out = s.replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A");
  if (title) out = out.replace(/:/g, "%3A").replace(/,/g, "%2C");
  return out;
}

main()
  .catch((err) => report("Spike crashed", String((err as Error)?.stack ?? err)))
  .finally(async () => {
    // Annotations (readable from the run page and the API) and the run summary
    for (const s of sections.slice(0, 10)) console.log(`::notice title=${esc(s.title, true)}::${esc(s.body.slice(0, 6000))}`);
    const md = sections.map((s) => `### ${s.title}\n\n\`\`\`\n${s.body}\n\`\`\``).join("\n\n");
    if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, md + "\n");
  });
