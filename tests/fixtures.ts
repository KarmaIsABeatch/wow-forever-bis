/** Small, made-up data for the tests (never real players). */
import type { NightDetail, NightPull, PullRaider, RaiderSummary, Requirement, WeekPoint } from "../shared/types.js";

export const REQ: Requirement[] = ["flaskOrElixir", "food", "weapon"];
/** A consumable key that stands for "had buffs" on a pull. */
export const FULL = { s10: 1 };

export function raider(key: string, extra: Partial<RaiderSummary> = {}): RaiderSummary {
  return {
    key,
    name: `Test ${key}`,
    cls: "Mage",
    spec: "Fire",
    role: "dps",
    member: true,
    nights: 1,
    kills: 0,
    bosses: {},
    weeks: [],
    ilvl: null,
    consumables: { pulls: 0, score: null, flaskOrElixir: null, food: null, weapon: null, potions: 0, extras: 0 },
    deaths: { onKills: 0, first: 0, pulls: 0 },
    ...extra,
  };
}

/** Weekly averages, one week apart from 2 Dec 2026. */
export function weeks(avgs: number[]): WeekPoint[] {
  return avgs.map((avg, i) => ({ week: new Date(Date.UTC(2026, 11, 2 + 7 * i)).toISOString().slice(0, 10), avg, kills: 1, ilvl: null }));
}

export function pr(extra: Partial<PullRaider> = {}): PullRaider {
  return { used: {}, missing: [], ...extra };
}

export function night(pulls: Partial<NightPull>[], raiders: string[]): NightDetail {
  return {
    code: "TEST",
    url: "https://example.test/reports/TEST",
    start: 0,
    end: 3_600_000,
    zone: 3002,
    raiders: raiders.map((key) => ({ key, name: `Test ${key}`, cls: "Mage", role: "dps", spec: "Fire" })),
    pulls: pulls.map((p, i) => ({ id: i + 1, boss: 1, kill: false, start: i * 60_000, duration: 60, bossPct: null, counted: true, raiders: {}, ...p })),
  };
}
