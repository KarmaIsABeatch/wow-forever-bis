/**
 * Which buffs, casts and weapon enchants are consumables (config/consumables.json), and whether a
 * raider had what the score requires on a boss pull. Pure functions: easy to test, no API calls.
 */
import type { ConsumableInfo, ConsumableKind, Requirement } from "../shared/types.js";

export interface KindConfig {
  ids?: Record<string, string>;
  /** Regular expressions (case-insensitive) on the buff or spell name from the logs. */
  match?: string[];
}

export interface ConsumablesConfig {
  required: Requirement[];
  pulls: { includeWipes: boolean; minSeconds: number };
  ignore: number[];
  flask: KindConfig;
  elixir: KindConfig;
  food: KindConfig;
  potion: KindConfig;
  rune: KindConfig;
  explosive: KindConfig;
  buff: KindConfig;
  weapon: { ids?: Record<string, string> };
}

/** Kinds checked by name, in this order (a "Flask of..." never ends up as an elixir). */
const SPELL_KINDS: Exclude<ConsumableKind, "weapon">[] = ["flask", "elixir", "food", "potion", "rune", "explosive", "buff"];

export class Consumables {
  private readonly byId = new Map<number, { kind: ConsumableKind; name: string }>();
  private readonly patterns: { kind: ConsumableKind; re: RegExp }[] = [];
  private readonly ignore: Set<number>;
  /** Everything classified so far, for the site's legend: key -> kind and name. */
  readonly seen: Record<string, ConsumableInfo> = {};

  constructor(readonly cfg: ConsumablesConfig) {
    this.ignore = new Set(cfg.ignore ?? []);
    for (const kind of SPELL_KINDS) {
      for (const [id, name] of Object.entries(cfg[kind]?.ids ?? {})) this.byId.set(Number(id), { kind, name });
      for (const p of cfg[kind]?.match ?? []) {
        try {
          this.patterns.push({ kind, re: new RegExp(p, "i") });
        } catch {
          console.warn(`config/consumables.json: "${p}" is not a valid pattern, skipped`);
        }
      }
    }
  }

  /** Kind of a buff or cast, by spell id first, then by name; null when it is not a consumable. */
  spell(id: number, name: string | undefined): { key: string; kind: ConsumableKind } | null {
    if (this.ignore.has(id)) return null;
    const known = this.byId.get(id);
    const kind = known?.kind ?? (name ? this.patterns.find((p) => p.re.test(name))?.kind : undefined);
    if (!kind) return null;
    const key = `s${id}`;
    if (!this.seen[key]) this.seen[key] = { kind, name: known?.name ?? name ?? key };
    return { key, kind };
  }

  /** A temporary weapon enchant: any one counts as a weapon consumable. */
  weapon(enchantId: number): { key: string; kind: "weapon" } {
    const key = `w${enchantId}`;
    if (!this.seen[key]) this.seen[key] = { kind: "weapon", name: this.cfg.weapon?.ids?.[String(enchantId)] ?? "" };
    return { key, kind: "weapon" };
  }

  /** Spell ids worth asking the logs about as casts (potions, runes, explosives), from the config. */
  castIds(): number[] {
    return [...this.byId.entries()].filter(([, v]) => ["potion", "rune", "explosive"].includes(v.kind)).map(([id]) => id);
  }

  /** True when a spell name looks like a potion, rune or explosive (to find new ones in the logs). */
  isCastConsumable(name: string): boolean {
    return this.patterns.some((p) => ["potion", "rune", "explosive"].includes(p.kind) && p.re.test(name));
  }
}

export interface PullConsumables {
  /** Consumable key -> count (1 for a buff present at the pull, number of casts otherwise). */
  used: Record<string, number>;
  kinds: Set<ConsumableKind>;
}

/**
 * One raider on one pull: buffs at the pull (combatant info), temporary weapon enchants and
 * consumable casts during the pull.
 */
export function classifyPull(
  c: Consumables,
  auras: number[],
  weaponEnchants: number[],
  casts: Record<string, number>,
  names: Record<string, string>,
): PullConsumables {
  const used: Record<string, number> = {};
  const kinds = new Set<ConsumableKind>();
  for (const id of new Set(auras)) {
    const hit = c.spell(id, names[id]);
    if (!hit) continue;
    used[hit.key] = 1;
    kinds.add(hit.kind);
  }
  for (const id of new Set(weaponEnchants)) {
    const hit = c.weapon(id);
    used[hit.key] = 1;
    kinds.add("weapon");
  }
  for (const [id, n] of Object.entries(casts)) {
    const hit = c.spell(Number(id), names[id]);
    if (!hit) continue;
    // A potion drunk just before the pull shows as a buff, one drunk during it as a cast: count the larger
    used[hit.key] = Math.max(used[hit.key] ?? 0, n);
    kinds.add(hit.kind);
  }
  return { used, kinds };
}

/** Requirements not met on a pull. */
export function missing(required: Requirement[], kinds: Set<ConsumableKind>): Requirement[] {
  return required.filter((r) =>
    r === "flaskOrElixir" ? !kinds.has("flask") && !kinds.has("elixir") : !kinds.has(r),
  );
}

/** Uses of a kind on a pull (potions per pull and the like). */
export function countKind(c: Consumables, used: Record<string, number>, kinds: ConsumableKind[]): number {
  let n = 0;
  for (const [key, count] of Object.entries(used)) if (kinds.includes(c.seen[key]?.kind)) n += count;
  return n;
}
