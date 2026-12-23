/**
 * The site's colours: the two factions' (also declared in web/src/theme.css, kept equal by a test), WoW class
 * and item quality colours, and the contrast maths the tests use.
 */

import type { Quality } from "./types.js";

/** Horde and Alliance: what each paints its pages with. Text colours read at 4.5:1 or more on every surface. */
export const THEMES = {
  alliance: {
    ground: "#14203a", panel: "#1b2a4a", panel2: "#26385f", rule: "#3b4f7d",
    ink: "#eef1f6", dim: "#b7c2d8", trim: "#e3bc5a", metal: "#8b9dbf",
    banner: "#1d4c9a", bannerLit: "#2a5db5", edgeColor: "#5d719c",
  },
  horde: {
    ground: "#231512", panel: "#2e1d17", panel2: "#3f2a20", rule: "#5a4032",
    ink: "#eadcc3", dim: "#c4ae90", trim: "#c9a66b", metal: "#8a7f76",
    banner: "#8e1b1b", bannerLit: "#a82a24", edgeColor: "#73685e",
  },
} as const;

/** What doesn't change sides: the neutral dark that items lie on, and the marks that mean something. */
export const COMMON = {
  item: "#1c1b1a", item2: "#2a2826", itemRule: "#4a4641", itemInk: "#f0ece5", itemDim: "#b9b2a8",
  star: "#ffd100", gain: "#6fdc6f", loss: "#f0a860", warn: "#ffb454",
} as const;

/** WoW class colours, by class id. Shaman blue is lightened: the game's reads badly on a dark page. */
const CLASS_COLORS: Record<number, string> = {
  1: "#c69b6d",
  2: "#f48cba",
  3: "#aad372",
  4: "#fff468",
  5: "#ffffff",
  7: "#4a9df7",
  8: "#3fc7eb",
  9: "#9a9bf2",
  11: "#ff7c0a",
};
export const classColor = (classId: number) => CLASS_COLORS[classId] ?? COMMON.itemInk;

/** The game's item quality colours, rare and epic lightened for the same reason. */
const QUALITY_COLORS: Record<Quality, string> = {
  POOR: "#9d9d9d",
  COMMON: "#ffffff",
  UNCOMMON: "#1eff00",
  RARE: "#3d95f5",
  EPIC: "#bc6bf5",
  LEGENDARY: "#ff8000",
  ARTIFACT: "#e6cc80",
  HEIRLOOM: "#00ccff",
};
export const qualityColor = (quality: Quality | undefined) => QUALITY_COLORS[quality ?? "COMMON"];

const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/** `fg` laid over `bg` at `alpha` (0-1), as an opaque hex colour. */
export function mix(fg: string, bg: string, alpha: number): string {
  const b = channels(bg);
  return "#" + channels(fg).map((c, i) => Math.round(c * alpha + b[i] * (1 - alpha)).toString(16).padStart(2, "0")).join("");
}

/** WCAG 2 contrast ratio between two hex colours (1 to 21). */
export function contrastRatio(a: string, b: string): number {
  const luminance = (hex: string) => {
    const [r, g, bl] = channels(hex).map((c) => {
      const s = c / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** A raid frame's bar in the class colour, as bright as white text on it allows, and what is left of the bar. */
export function frameColors(classId: number): { full: string; empty: string } {
  const color = classColor(classId);
  let alpha = 0.74;
  while (contrastRatio("#ffffff", mix(color, "#000000", alpha)) < 4.6) alpha -= 0.02;
  return { full: mix(color, "#000000", alpha), empty: mix(color, COMMON.item, 0.12) };
}
