/** SVG marks: the guild's moon and the menu icons (24×24, stroked, decorative). */
import { useId, type ReactNode } from "react";

/** The guild's mark: Minuit is midnight, so a moon (value = how much of it is lit, 0-100). */
export function Moon({ value, size = 22, className = "" }: { value: number; size?: number; className?: string }) {
  const id = useId().replace(/:/g, "");
  const f = Math.max(0, Math.min(1, value / 100));
  const r = 10;
  const c = 12;
  const rx = r * Math.abs(1 - 2 * f);
  const lit = `M ${c} ${c - r} A ${r} ${r} 0 0 1 ${c} ${c + r} A ${rx} ${r} 0 0 ${f > 0.5 ? 1 : 0} ${c} ${c - r} Z`;
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} className={`shrink-0 ${className}`} aria-hidden>
      <defs>
        <radialGradient id={`moon-${id}`} cx="0.4" cy="0.38" r="0.75">
          <stop offset="0" stopColor="#fffaf0" />
          <stop offset="0.6" stopColor="var(--color-moon)" />
          <stop offset="1" stopColor="#d9c98f" />
        </radialGradient>
      </defs>
      <circle cx={c} cy={c} r={r} fill="#252c5c" stroke="rgb(243 232 194 / 0.28)" strokeWidth="0.7" />
      {f > 0 ? <path d={lit} fill={`url(#moon-${id})`} /> : null}
    </svg>
  );
}

function Icon({ children, size = 20, className = "" }: { children: ReactNode; size?: number; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`shrink-0 ${className}`}
      aria-hidden
    >
      {children}
    </svg>
  );
}
type IconProps = { size?: number; className?: string };

export const IconHome = (p: IconProps) => (
  <Icon {...p}>
    <path d="M3 10.5 12 3l9 7.5" />
    <path d="M5 9.5V21h14V9.5" />
    <path d="M10 21v-6h4v6" />
  </Icon>
);
export const IconUsers = (p: IconProps) => (
  <Icon {...p}>
    <circle cx="9" cy="8" r="3.5" />
    <path d="M2.5 20a6.5 6.5 0 0 1 13 0" />
    <path d="M16 4.6a3.5 3.5 0 0 1 0 6.8" />
    <path d="M18 13.8a5.6 5.6 0 0 1 3.5 5.2" />
  </Icon>
);
export const IconSwords = (p: IconProps) => (
  <Icon {...p}>
    <path d="M4 4l10 10" />
    <path d="M20 4 10 14" />
    <path d="M7 15l2 2" />
    <path d="M17 15l-2 2" />
    <path d="M5 19l3-3" />
    <path d="M19 19l-3-3" />
  </Icon>
);
export const IconFlask = (p: IconProps) => (
  <Icon {...p}>
    <path d="M9 3h6" />
    <path d="M10 3v6.5L4.8 18.2A2 2 0 0 0 6.5 21h11a2 2 0 0 0 1.7-2.8L14 9.5V3" />
    <path d="M7.5 15h9" />
  </Icon>
);
export const IconMoon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z" />
  </Icon>
);
export const IconChevron = (p: IconProps) => (
  <Icon {...p}>
    <path d="m9 6 6 6-6 6" />
  </Icon>
);
