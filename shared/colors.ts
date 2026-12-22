/**
 * The site's colours: the theme tokens (also declared in web/src/styles.css, kept equal by a test),
 * WoW class colours, and the contrast maths the tests use.
 */

import type { Quality } from "./types.js";

/** Theme tokens. Every text colour reads at 4.5:1 or more on night, panel, panel2 and tooltip. */
export const THEME = {
  night: "#0c1024",
  panel: "#141a36",
  panel2: "#1c2349",
  rule: "#2a3160",
  moonlight: "#e6eaf7",
  haze: "#a3abcf",
  moonwell: "#74dccd",
  moon: "#f3e8c2",
  gain: "#6be38b",
  loss: "#ef9a9a",
  warn: "#e8c25a",
  tooltip: "#090c1c",
} as const;

/** WoW class colours, by class id. Shaman blue is lightened: the game's reads badly on a night sky. */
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
export const classColor = (classId: number) => CLASS_COLORS[classId] ?? THEME.moonlight;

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
