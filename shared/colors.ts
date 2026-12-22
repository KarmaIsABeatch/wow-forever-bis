/**
 * The site's colours: the theme tokens (also declared in web/src/styles.css, kept equal by a test),
 * Warcraft Logs' parse tiers, WoW class colours, and the contrast maths the tests use.
 */

/** Theme tokens. Every text colour reads at 4.5:1 or more on night, panel and panel2. */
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
} as const;

/** WoW class colours, by Warcraft Logs class name. Shaman blue is lightened so names stay readable at night. */
const CLASS_COLORS: Record<string, string> = {
  Warrior: "#C69B6D",
  Paladin: "#F48CBA",
  Hunter: "#AAD372",
  Rogue: "#FFF468",
  Priest: "#FFFFFF",
  Shaman: "#3D95F5",
  Mage: "#3FC7EB",
  Warlock: "#8788EE",
  Druid: "#FF7C0A",
};
export const classColor = (cls: string) => CLASS_COLORS[cls] ?? "#c9cfe6";

/**
 * Warcraft Logs' parse colours, as every raider knows them: grey < 25, green < 50, blue < 75,
 * purple < 95, orange < 99, pink 99, gold 100. Grey, blue and purple are lighter than on the site
 * so the numbers keep a readable contrast on the night background; the number itself is the value.
 */
export function parseColor(p: number): string {
  if (p >= 100) return "#e5cc80";
  if (p >= 99) return "#e268a8";
  if (p >= 95) return "#ff8000";
  if (p >= 75) return "#b768ff";
  if (p >= 50) return "#3d95f5";
  if (p >= 25) return "#1eff00";
  return "#9aa1bd";
}

/** Parse tiles: the tier colour at this opacity over the panel, the number in the tier colour. */
export const TILE_ALPHA = 0.1;

const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/** `fg` laid over `bg` at `alpha` (0-1), as an opaque hex colour. */
export function mix(fg: string, bg: string, alpha: number): string {
  const b = channels(bg);
  return "#" + channels(fg).map((c, i) => Math.round(c * alpha + b[i] * (1 - alpha)).toString(16).padStart(2, "0")).join("");
}

export const tileBackground = (p: number) => mix(parseColor(p), THEME.panel, TILE_ALPHA);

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
