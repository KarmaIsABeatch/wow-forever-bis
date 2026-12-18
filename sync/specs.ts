/**
 * Which spec a character plays, what their talents change, and where they stand against caps.
 *
 *   spec    = officer override (config/guild.json) > talent tree with the most points > class default.
 *             When two specs share a tree (Feral Combat: cat and bear), the gear decides:
 *             defense / dodge / parry / block / bonus armor on the gear means a tank.
 *   talents = names (for talentWeights) and the hit % their texts give (for the hit cap).
 *   caps    = base + talents + gear, compared with the spec's caps from config/stat-weights.json.
 */
import { l10n } from "./catalog.js";
import { capAmount, capUnitWeight, type CapState, type Weights } from "./upgrades.js";
import { CAP_BASE, CLASSES } from "../shared/gamedata.js";
import type { CapGroup, CapStatus, CatalogItem, EquipSlot, SpecWeights, WeightsFile } from "../shared/types.js";

type Json = any; // Raw Blizzard payloads

const slugify = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export interface TalentInfo {
  /** False when the payload has no talent list (the guides' usual values are used then). */
  found: boolean;
  /** English names of the talents the character has. */
  names: Set<string>;
  /**
   * Hit % the talents give, read from their texts ("Improves your chance to hit by 3%"): `any` when the text
   * names no attack type, `spell` for "... to hit with (Shadow) spells", `physical` for melee or ranged only.
   */
  hit: { any: number; spell: number; physical: number };
  /** Talent texts that mention hit, to check the reading (written to meta.json). */
  hitTexts: string[];
}

const HIT_RE = /\b(?:increases|improves) your chance to hit( with [^.%]*?)? by (\d+(?:\.\d+)?)%/i;

export function readTalents(group: Json): TalentInfo {
  const info: TalentInfo = { found: false, names: new Set(), hit: { any: 0, spell: 0, physical: 0 }, hitTexts: [] };
  for (const spec of group?.specializations ?? []) {
    for (const t of spec?.talents ?? []) {
      info.found = true;
      const name = l10n(t?.talent?.name ?? t?.name).en;
      const rank = Number(t?.talent_rank ?? t?.rank ?? 1);
      if (name && rank > 0) info.names.add(name);
      const desc = l10n(t?.spell_tooltip?.description ?? t?.description ?? t?.tooltip?.description).en;
      if (!desc || !/\bhit\b/i.test(desc)) continue;
      info.hitTexts.push(`${name}: ${desc}`.replace(/\s+/g, " ").slice(0, 200));
      const m = desc.match(HIT_RE);
      if (m) {
        const what = (m[1] ?? "").toLowerCase();
        info.hit[!what ? "any" : what.includes("spell") ? "spell" : "physical"] += Number(m[2]);
      }
    }
  }
  return info;
}

/** Defense, avoidance, block and bonus armor on the gear: enough of it means the character tanks. */
export function looksLikeTank(equipped: Partial<Record<EquipSlot, CatalogItem>>): boolean {
  let n = 0;
  for (const it of Object.values(equipped)) {
    if (!it) continue;
    const s = it.stats;
    n += (s.DEFENSE_SKILL_RATING ?? 0) + (s.DODGE_RATING ?? 0) + (s.PARRY_RATING ?? 0) + (s.BLOCK_RATING ?? 0) + (s.EXTRA_ARMOR ?? 0) / 5;
  }
  return n >= 25;
}

export function chooseSpec(opts: {
  specs: WeightsFile["specs"];
  classId: number;
  override?: string;
  /** Talent tree with the most points (English name), if any. */
  topTree?: string;
  equipped: Partial<Record<EquipSlot, CatalogItem>>;
}): { specKey: string; source: "override" | "talents" | "default" } {
  const { specs, classId } = opts;
  const cls = CLASSES[classId];
  const ofClass = Object.keys(specs).filter((k) => specs[k].classId === classId);
  // Two specs on one tree: the gear picks the tank or the other one
  const byGear = (keys: string[]) => {
    if (keys.length < 2) return keys[0];
    const tank = looksLikeTank(opts.equipped);
    return keys.find((k) => (specs[k].role === "tank") === tank) ?? keys[0];
  };
  const forTree = (tree: string) => {
    const guess = `${cls?.slug}-${tree}`;
    const exact = ofClass.filter((k) => k === guess || specs[k].tree === tree);
    if (exact.length) return byGear(exact);
    return ofClass.find((k) => k.startsWith(guess) || guess.startsWith(k));
  };

  if (opts.override) {
    if (specs[opts.override]) return { specKey: opts.override, source: "override" };
    // An old key such as "druid-feral-combat": read it as a talent tree
    const tree = cls ? opts.override.replace(new RegExp(`^${cls.slug}-`), "") : "";
    const k = tree ? forTree(tree) : undefined;
    if (k) return { specKey: k, source: "override" };
  }
  if (opts.topTree && cls) {
    const k = forTree(slugify(opts.topTree));
    if (k) return { specKey: k, source: "talents" };
  }
  return { specKey: ofClass[0] ?? "", source: "default" };
}

/** The spec's weights, with talentWeights applied for the talents the character has. */
export function weightsFor(spec: SpecWeights | undefined, talents: TalentInfo): { weights: Weights; applied: string[] } {
  const weights: Weights = { ...(spec?.weights ?? {}) };
  const applied: string[] = [];
  const have = new Set([...talents.names].map((n) => n.toLowerCase()));
  for (const [talent, extra] of Object.entries(spec?.talentWeights ?? {})) {
    if (!have.has(talent.toLowerCase())) continue;
    Object.assign(weights, extra);
    applied.push(talent);
  }
  return { weights, applied };
}

/** Where the character stands against each of the spec's caps. */
export function capsFor(
  spec: SpecWeights | undefined,
  weights: Weights,
  equipped: Partial<Record<EquipSlot, CatalogItem>>,
  talents: TalentInfo,
): { states: CapState[]; status: CapStatus[] } {
  const states: CapState[] = [];
  const status: CapStatus[] = [];
  for (const [g, rule] of Object.entries(spec?.caps ?? {})) {
    if (!rule) continue;
    const group = g as CapGroup;
    const gear = Object.values(equipped).reduce((n, it) => n + capAmount(it, group), 0);
    // Hit from talents: read from the character's talents (spell hit only counts for casters,
    // melee/ranged hit only for the others); the guide's usual value when the talents can't be read
    const fromTalents = group === "HIT" && talents.found;
    const talent = group !== "HIT" ? rule.talent ?? 0
      : fromTalents ? talents.hit.any + (rule.spell ? talents.hit.spell : talents.hit.physical)
      : rule.talent ?? 0;
    const current = CAP_BASE[group] + talent + gear;
    states.push({ group, cap: rule.cap, after: rule.after, current, perUnit: capUnitWeight(weights, group) });
    status.push({
      group, value: round(current), cap: rule.cap, gear: round(gear), talent: round(talent),
      ...(talent ? { talentSource: fromTalents ? ("talents" as const) : ("guide" as const) } : {}),
    });
  }
  return { states, status };
}

const round = (n: number) => Math.round(n * 10) / 10;
