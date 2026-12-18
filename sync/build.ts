/**
 * From the cached reports to what the website shows: per raider (parses per boss, weekly progress,
 * consumables, deaths, attendance), per raid night, and the detail files. Pure: no API calls.
 */
import type {
  BossStats, ConsumableStats, L10n, NightDetail, NightPull, NightSummary, PullRaider, RaiderDetail, RaiderKill,
  RaiderNight, RaiderSummary, Requirement, Role, Summary, WeekPoint, Zone,
} from "../shared/types.js";
import { classifyPull, countKind, missing, type Consumables } from "./consumables.js";
import type { CachedReport, WclZone } from "./logs.js";

export const fold = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
/** "Kalyth Valewind" or Blizzard's slug "kalyth-valewind" -> "kalyth-valewind". */
export const keyOf = (s: string) => fold(s).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export interface BuildOptions {
  site: string;
  zones: WclZone[];
  zoneNames: Record<string, L10n>;
  /** Guild members' keys, or null when the roster could not be read (everyone counts as a member). */
  members: Set<string> | null;
  membersOnly: boolean;
  include: string[];
  exclude: string[];
  consumables: Consumables;
}

export interface BuildResult {
  summary: Summary;
  nights: NightDetail[];
  raiders: RaiderDetail[];
}

const round1 = (x: number) => Math.round(x * 10) / 10;
const mean = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null);
function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
/** Wednesday 05:00 UTC starts a raid week on EU servers (the weekly reset). */
export function raidWeek(ms: number): string {
  const d = new Date(ms - 5 * 3600_000);
  const back = (d.getUTCDay() + 7 - 3) % 7; // days since Wednesday
  const wed = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - back));
  return wed.toISOString().slice(0, 10);
}
function mostCommon<T extends string>(counts: Map<T, number>, fallback: T): T {
  let best = fallback;
  let n = -1;
  for (const [k, v] of counts) if (v > n) [best, n] = [k, v];
  return best;
}
const reportUrl = (site: string, code: string) => `${site}/reports/${code}`;

interface Acc {
  key: string;
  name: string;
  cls: string;
  member: boolean;
  roles: Map<Role, number>;
  specs: Map<string, number>;
  kills: RaiderKill[];
  nights: Map<string, RaiderNight & { parses: number[]; scores: number[]; metCount: Partial<Record<Requirement, number>>; counted: number }>;
  pulls: number;
  counted: number;
  scores: number[];
  met: Partial<Record<Requirement, number>>;
  potions: number;
  extras: number;
  deathsOnKills: number;
  firstDeaths: number;
  lastIlvl: { at: number; ilvl: number } | null;
}

export function build(reports: CachedReport[], o: BuildOptions): BuildResult {
  const c = o.consumables;
  const required = c.cfg.required;
  const include = new Set(o.include.map(keyOf));
  const exclude = new Set(o.exclude.map(keyOf));
  const accs = new Map<string, Acc>();
  const nightDetails: NightDetail[] = [];
  const nightSummaries: NightSummary[] = [];
  const bossNames = new Map<number, string>();

  for (const report of [...reports].sort((a, b) => a.start - b.start)) {
    for (const [id, name] of Object.entries(report.bosses)) bossNames.set(Number(id), name);
    const detail: NightDetail = {
      code: report.code,
      url: reportUrl(o.site, report.code),
      start: report.start,
      end: report.end,
      zone: report.zone,
      raiders: [],
      pulls: [],
    };
    const present = new Map<string, Acc>();
    const nightParses: number[] = [];
    const nightScores: number[] = [];
    let nightDeaths = 0;

    const accFor = (actorId: string): Acc | null => {
      const actor = report.actors[actorId];
      if (!actor) return null;
      const key = keyOf(actor.name);
      if (!key || exclude.has(key)) return null;
      const member = o.members ? o.members.has(key) : true;
      if (!member && o.membersOnly && !include.has(key)) return null;
      let acc = accs.get(key);
      if (!acc) {
        acc = {
          key, name: actor.name, cls: actor.cls, member, roles: new Map(), specs: new Map(), kills: [], nights: new Map(),
          pulls: 0, counted: 0, scores: [], met: {}, potions: 0, extras: 0, deathsOnKills: 0, firstDeaths: 0, lastIlvl: null,
        };
        accs.set(key, acc);
      }
      acc.name = actor.name; // latest spelling
      return acc;
    };

    for (const pull of report.pulls) {
      const duration = Math.round((pull.end - pull.start) / 1000);
      const counted = (pull.kill || c.cfg.pulls.includeWipes) && duration >= c.cfg.pulls.minSeconds;
      // First to die among everyone in the raid
      let firstActor: string | null = null;
      for (const [id, d] of Object.entries(pull.deaths)) {
        if (firstActor === null || d.t < pull.deaths[firstActor].t) firstActor = id;
      }
      const np: NightPull = {
        id: pull.id, boss: pull.boss, kill: pull.kill, start: pull.start, duration, bossPct: pull.kill ? null : pull.bossPct, counted, raiders: {},
      };
      const when = report.start + pull.start;
      for (const actorId of pull.players.map(String)) {
        const acc = accFor(actorId);
        if (!acc) continue;
        if (!present.has(acc.key)) present.set(acc.key, acc);
        let night = acc.nights.get(report.code);
        if (!night) {
          night = {
            code: report.code, date: report.start, zone: report.zone, pulls: 0, kills: 0, avgParse: null, score: null, met: {}, used: {},
            potions: 0, deaths: 0, parses: [], scores: [], metCount: {}, counted: 0,
          };
          acc.nights.set(report.code, night);
        }
        acc.pulls++;
        night.pulls++;
        const pr: PullRaider = { used: {}, missing: [] };

        const rank = pull.ranks[actorId];
        if (rank) {
          acc.roles.set(rank.role, (acc.roles.get(rank.role) ?? 0) + 1);
          if (rank.spec) acc.specs.set(rank.spec, (acc.specs.get(rank.spec) ?? 0) + 1);
        }
        if (pull.kill && rank) {
          pr.parse = rank.pct;
          pr.amount = rank.amount;
          pr.metric = rank.metric;
          pr.spec = rank.spec;
          if (rank.ilvl) pr.ilvl = rank.ilvl;
          acc.kills.push({
            night: report.code, pull: pull.id, boss: pull.boss, date: when, parse: rank.pct, amount: rank.amount,
            metric: rank.metric, ilvl: rank.ilvl, spec: rank.spec,
          });
          night.kills++;
          night.parses.push(rank.pct);
          nightParses.push(rank.pct);
        }
        const ilvl = rank?.ilvl ?? pull.ilvl[actorId] ?? null;
        if (ilvl && (!acc.lastIlvl || when >= acc.lastIlvl.at)) acc.lastIlvl = { at: when, ilvl };

        // Consumables: only when the logs have the raider's buffs at the pull
        if (pull.auras[actorId]) {
          const { used, kinds } = classifyPull(c, pull.auras[actorId], pull.weapon[actorId] ?? [], pull.casts[actorId] ?? {}, report.names);
          pr.used = used;
          pr.missing = missing(required, kinds);
          if (counted) {
            const score = required.length ? (100 * (required.length - pr.missing.length)) / required.length : 100;
            acc.counted++;
            acc.scores.push(score);
            night.counted++;
            night.scores.push(score);
            nightScores.push(score);
            for (const r of required) {
              if (!pr.missing.includes(r)) {
                acc.met[r] = (acc.met[r] ?? 0) + 1;
                night.metCount[r] = (night.metCount[r] ?? 0) + 1;
              }
            }
            const potions = countKind(c, used, ["potion"]);
            acc.potions += potions;
            night.potions += potions;
            acc.extras += countKind(c, used, ["rune", "explosive", "buff"]);
            for (const [k, n] of Object.entries(used)) night.used[k] = (night.used[k] ?? 0) + n;
          }
        }

        const death = pull.deaths[actorId];
        if (death) {
          pr.death = { t: Math.round(death.t / 100) / 10, by: death.by, first: firstActor === actorId };
          if (firstActor === actorId) acc.firstDeaths++;
          if (pull.kill) {
            acc.deathsOnKills++;
            night.deaths++;
            nightDeaths++;
          }
        }
        np.raiders[acc.key] = pr;
      }
      detail.pulls.push(np);
    }

    for (const acc of present.values()) {
      detail.raiders.push({ key: acc.key, name: acc.name, cls: acc.cls, role: mostCommon(acc.roles, "dps"), spec: mostCommon(acc.specs, "") });
    }
    detail.raiders.sort((a, b) => a.name.localeCompare(b.name));
    nightDetails.push(detail);
    const killed = report.pulls.filter((p) => p.kill);
    const avgParse = mean(nightParses);
    const cons = mean(nightScores);
    nightSummaries.push({
      code: report.code,
      url: detail.url,
      start: report.start,
      end: report.end,
      zone: report.zone,
      pulls: report.pulls.length,
      kills: killed.length,
      bosses: killed.map((p) => p.boss),
      raiders: present.size,
      avgParse: avgParse === null ? null : round1(avgParse),
      consumables: cons === null ? null : Math.round(cons),
      deathsOnKills: nightDeaths,
    });
  }

  // Raiders
  const raiders: RaiderSummary[] = [];
  const details: RaiderDetail[] = [];
  for (const acc of accs.values()) {
    const role = mostCommon(acc.roles, "dps");
    const spec = mostCommon(acc.specs, "");
    const byBoss = new Map<number, RaiderKill[]>();
    for (const k of acc.kills) byBoss.set(k.boss, [...(byBoss.get(k.boss) ?? []), k]);
    const bosses: Record<string, BossStats> = {};
    for (const [boss, kills] of byBoss) {
      const sorted = [...kills].sort((a, b) => a.date - b.date);
      const last = sorted[sorted.length - 1];
      bosses[boss] = {
        kills: kills.length,
        best: Math.max(...kills.map((k) => k.parse)),
        median: round1(median(kills.map((k) => k.parse))),
        last: last.parse,
        lastDate: last.date,
        bestAmount: Math.max(...kills.map((k) => k.amount)),
      };
    }
    const weeks = new Map<string, RaiderKill[]>();
    for (const k of acc.kills) {
      const w = raidWeek(k.date);
      weeks.set(w, [...(weeks.get(w) ?? []), k]);
    }
    const weekPoints: WeekPoint[] = [...weeks.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([week, kills]) => {
        const il = kills.map((k) => k.ilvl).filter((x): x is number => typeof x === "number");
        return { week, avg: round1(mean(kills.map((k) => k.parse)) ?? 0), kills: kills.length, ilvl: il.length ? round1(mean(il)!) : null };
      });
    const pct = (n: number | undefined) => (acc.counted ? Math.round((100 * (n ?? 0)) / acc.counted) : null);
    const consumables: ConsumableStats = {
      pulls: acc.counted,
      score: acc.scores.length ? Math.round(mean(acc.scores)!) : null,
      flaskOrElixir: required.includes("flaskOrElixir") ? pct(acc.met.flaskOrElixir) : null,
      food: required.includes("food") ? pct(acc.met.food) : null,
      weapon: required.includes("weapon") ? pct(acc.met.weapon) : null,
      potions: acc.counted ? Math.round((100 * acc.potions) / acc.counted) / 100 : 0,
      extras: acc.counted ? Math.round((100 * acc.extras) / acc.counted) / 100 : 0,
    };
    raiders.push({
      key: acc.key,
      name: acc.name,
      cls: acc.cls,
      spec,
      role,
      member: acc.member,
      nights: acc.nights.size,
      kills: acc.kills.length,
      bosses,
      weeks: weekPoints,
      ilvl: acc.lastIlvl?.ilvl ?? null,
      consumables,
      deaths: { onKills: acc.deathsOnKills, first: acc.firstDeaths, pulls: acc.pulls },
    });
    const nights: RaiderNight[] = [...acc.nights.values()]
      .sort((a, b) => b.date - a.date)
      .map(({ parses, scores, metCount, counted, ...n }) => ({
        ...n,
        avgParse: parses.length ? round1(mean(parses)!) : null,
        score: scores.length ? Math.round(mean(scores)!) : null,
        met: Object.fromEntries(required.map((r) => [r, counted ? Math.round((100 * (metCount[r] ?? 0)) / counted) : 0])),
      }));
    details.push({ key: acc.key, name: acc.name, cls: acc.cls, role, spec, kills: [...acc.kills].sort((a, b) => a.date - b.date), nights });
  }
  raiders.sort((a, b) => a.name.localeCompare(b.name));

  // Raids and bosses: Warcraft Logs' list (in-game order), only the raids the guild has logs of
  const loggedZones = new Set(reports.map((r) => r.zone));
  const zones: Zone[] = o.zones
    .filter((z) => loggedZones.has(z.id))
    .map((z) => ({
      id: z.id,
      name: o.zoneNames[z.id] ?? { en: z.name, fr: z.name },
      bosses: z.bosses.map((b) => ({ id: b.id, name: { en: b.name, fr: b.name } })),
    }));
  // A boss seen in the logs but missing from the list (new raid, list not loaded) still gets a column
  const listed = new Set(zones.flatMap((z) => z.bosses.map((b) => b.id)));
  for (const report of reports) {
    for (const p of report.pulls) {
      if (listed.has(p.boss)) continue;
      listed.add(p.boss);
      let zone = zones.find((z) => z.id === report.zone);
      if (!zone) {
        zone = { id: report.zone ?? 0, name: o.zoneNames[report.zone ?? 0] ?? { en: report.zoneName ?? "?", fr: report.zoneName ?? "?" }, bosses: [] };
        zones.push(zone);
      }
      const name = bossNames.get(p.boss) ?? String(p.boss);
      zone.bosses.push({ id: p.boss, name: { en: name, fr: name } });
    }
  }

  return {
    summary: {
      generatedAt: new Date().toISOString(),
      zones,
      nights: nightSummaries.sort((a, b) => b.start - a.start),
      raiders,
      required,
      consumables: c.seen,
    },
    nights: nightDetails,
    raiders: details,
  };
}
