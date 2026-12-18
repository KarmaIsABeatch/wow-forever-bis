/**
 * Raid weeks, shared by the sync and the website. A raid week starts on Wednesday at 05:00 UTC
 * (around the EU weekly reset), so a raid that runs past midnight stays in its week.
 */
const RESET = "T05:00:00Z";

/** The raid week a time falls in, named by the date of its Wednesday, e.g. "2026-12-09". */
export function raidWeek(ms: number): string {
  const d = new Date(ms - 5 * 3600_000);
  const back = (d.getUTCDay() + 7 - 3) % 7; // days since Wednesday
  const wed = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - back));
  return wed.toISOString().slice(0, 10);
}

/** When a raid week starts, in milliseconds. */
export const raidWeekStart = (week: string) => Date.parse(`${week}${RESET}`);
