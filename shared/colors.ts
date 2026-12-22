/**
 * The site's colours: the theme tokens (also declared in web/src/styles.css, kept equal by a test),
 * WoW class colours, and the contrast maths the tests use.
 */

import type { Quality } from "./types.js";

/**
 * Theme tokens: the game's own interface, dark leather and bronze, yellow titles, red buttons. Text colours
 * read at 4.5:1 or more on ground, panel, panel2 and tooltip.
 */
export const THEME = {
  ground: "#15110c",
  panel: "#211910",
  panel2: "#30251a",
  rule: "#4a3a24",
  bronze: "#9a7a45",
  ink: "#f3ead7",
  dim: "#bfae90",
  gold: "#ffd100",
  gain: "#5fe05f",
  loss: "#ff7a6b",
  warn: "#ff9f50",
  button: "#7a150d",
  xp: "#6d2b9c",
  meter: "#6e5212",
  skill: "#27418f",
  done: "#1b6126",
  tooltip: "#0c0e20",
  parchment: "#dcc595",
  quill: "#2b1a0a",
} as const;

/** WoW class colours, by class id. Shaman blue is lightened: the game's reads badly on a dark window. */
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
export const classColor = (classId: number) => CLASS_COLORS[classId] ?? THEME.ink;

/** The game's item quality colours, rare and epic lightened for the same reason. */
const QUALITY_COLORS: Record<Quality, string> = {
  POOR: "#9d9d9d",
  COMMON: "#ffffff",
  UNCOMMON: "#1eff00",
  RARE: "#4f9cff",
  EPIC: "#c07bf7",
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

/** A raid frame's bar in the class colour, as bright as white text on its shine allows, and what is left of the bar. */
export function frameColors(classId: number): { full: string; empty: string } {
  const color = classColor(classId);
  let alpha = 0.74;
  while (contrastRatio("#ffffff", mix("#ffffff", mix(color, "#000000", alpha), 0.1)) < 4.6) alpha -= 0.02;
  return { full: mix(color, "#000000", alpha), empty: mix(color, THEME.ground, 0.12) };
}
