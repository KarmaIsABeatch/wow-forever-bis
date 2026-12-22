/** The raid as raid frames: tanks, healers, damage, and how full each raider's bar is. */
import type { Role } from "./types.js";

export interface Frame<T> {
  raider: T;
  /** How full the bar is, 0-1: the item level between the guild's lowest and its highest. */
  share: number;
}

const ROLES: Role[] = ["tank", "healer", "dps"];
/** The lowest level of the guild still fills this much: nobody looks dead. */
const LOWEST = 0.25;

type Leveled = { role: Role; ilvl: number | null };
const levelsOf = (roster: Leveled[]) => roster.map((r) => r.ilvl).filter((n): n is number => n !== null);

/** One group per role somebody plays, the best gear first. */
export function raidGroups<T extends Leveled & { id: number }>(roster: T[]): { role: Role; raiders: Frame<T>[] }[] {
  const levels = levelsOf(roster);
  const [min, max] = [Math.min(...levels), Math.max(...levels)];
  const share = (r: T) => (r.ilvl === null ? 0 : max === min ? 1 : LOWEST + (1 - LOWEST) * ((r.ilvl - min) / (max - min)));
  return ROLES.map((role) => ({
    role,
    raiders: roster.filter((r) => r.role === role).sort((a, b) => (b.ilvl ?? 0) - (a.ilvl ?? 0) || a.id - b.id).map((raider) => ({ raider, share: share(raider) })),
  })).filter((g) => g.raiders.length);
}

export function averageLevel(roster: Leveled[]): number | null {
  const levels = levelsOf(roster);
  return levels.length ? levels.reduce((a, b) => a + b, 0) / levels.length : null;
}
