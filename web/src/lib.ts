/** Colours, formats and small calculations shared by the pages. */
import type { RaiderSummary, Role, Summary, Zone } from "../../shared/types";
import type { Lang } from "./i18n";

export { weekDelta } from "../../shared/recap";

export { classColor, parseColor } from "../../shared/colors";

export const ROLES: Role[] = ["tank", "healer", "dps"];

const locale = (lang: Lang) => (lang === "fr" ? "fr-FR" : "en-GB");
export const fmtDate = (ms: number, lang: Lang) =>
  new Date(ms).toLocaleDateString(locale(lang), { weekday: "short", day: "numeric", month: "short" });
export const fmtDay = (ms: number, lang: Lang) => new Date(ms).toLocaleDateString(locale(lang), { day: "numeric", month: "short" });
export const fmtTime = (ms: number, lang: Lang) => new Date(ms).toLocaleTimeString(locale(lang), { hour: "2-digit", minute: "2-digit" });
export const fmtNumber = (n: number, lang: Lang, digits = 0) =>
  n.toLocaleString(locale(lang), { maximumFractionDigits: digits, minimumFractionDigits: digits });
export function fmtDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h) return `${h} h ${String(m).padStart(2, "0")}`;
  return `${m}:${String(s % 60).padStart(2, "0")}`;
}
/** Wednesday of a raid week ("2026-12-16") as "16 Dec". */
export const fmtWeek = (week: string, lang: Lang) => fmtDay(Date.parse(`${week}T12:00:00Z`), lang);

export const mean = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null);

/** Bosses of one raid, or of every raid when zoneId is null. */
export function bossesOf(zones: Zone[], zoneId: number | null): number[] {
  return zones.filter((z) => zoneId === null || z.id === zoneId).flatMap((z) => z.bosses.map((b) => b.id));
}

/** Average of a raider's best (or median, or last) parse per boss, like Warcraft Logs' "Best Perf. Avg". */
export function perfAvg(r: RaiderSummary, bosses: number[], stat: "best" | "median" | "last"): number | null {
  const xs = bosses.map((b) => r.bosses[b]?.[stat]).filter((x): x is number => typeof x === "number");
  const m = mean(xs);
  return m === null ? null : Math.round(m * 10) / 10;
}

export function bossName(summary: Summary, id: number) {
  for (const z of summary.zones) {
    const b = z.bosses.find((x) => x.id === id);
    if (b) return b.name;
  }
  return { en: String(id), fr: String(id) };
}
export const zoneOf = (summary: Summary, id: number | null) => summary.zones.find((z) => z.id === id) ?? null;

/** Sort helper: nulls always last, whatever the direction. */
export function compare<T>(a: T, b: T, get: (x: T) => number | string | null, dir: 1 | -1): number {
  const x = get(a);
  const y = get(b);
  if (x === null && y === null) return 0;
  if (x === null) return 1;
  if (y === null) return -1;
  if (typeof x === "string" && typeof y === "string") return dir * x.localeCompare(y);
  return dir * ((x as number) - (y as number));
}
