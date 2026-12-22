/** SVG marks: the moon, and the interface's icons (24×24, stroked). All decorative: the text beside them speaks. */
import { useId, type ReactNode } from "react";

/** A moon lit at `value` percent: how much of the best gear is worn. The guild is called Minuit, midnight. */
export function Moon({ value, size = 22, className = "" }: { value: number; size?: number; className?: string }) {
  const id = useId();
  const f = Math.max(0, Math.min(1, value / 100));
  const r = 11;
  const c = 12;
  const rx = r * Math.abs(1 - 2 * f);
  const lit = `M ${c} ${c - r} A ${r} ${r} 0 0 1 ${c} ${c + r} A ${rx} ${r} 0 0 ${f > 0.5 ? 1 : 0} ${c} ${c - r} Z`;
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} className={`shrink-0 ${className}`} aria-hidden>
      <defs>
        <radialGradient id={id} cx="0.62" cy="0.36" r="0.8">
          <stop offset="0" stopColor="#fffaf0" />
          <stop offset="0.55" stopColor="var(--color-moon)" />
          <stop offset="1" stopColor="#cdbb83" />
        </radialGradient>
      </defs>
      <circle cx={c} cy={c} r={r} fill="#252c5c" />
      {f > 0 ? <path d={lit} fill={`url(#${id})`} /> : null}
    </svg>
  );
}

function Icon({ children, size = 20, className = "" }: { children: ReactNode; size?: number; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8"
      strokeLinecap="round" strokeLinejoin="round" className={`shrink-0 ${className}`} aria-hidden
    >
      {children}
    </svg>
  );
}
type IconProps = { size?: number; className?: string };

export const IconHome = (p: IconProps) => (
  <Icon {...p}>
    <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z" />
    <path d="M17 3v4M15 5h4" />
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
export const IconChest = (p: IconProps) => (
  <Icon {...p}>
    <path d="M3.5 12V9a4.5 4.5 0 0 1 4.5-4.5h8A4.5 4.5 0 0 1 20.5 9v3" />
    <path d="M3.5 12h17v7.5h-17z" />
    <path d="M10 10.5h4v4h-4z" />
  </Icon>
);
export const IconList = (p: IconProps) => (
  <Icon {...p}>
    <path d="M12 3.5 19 6v5.5c0 4.2-2.9 7.4-7 9-4.1-1.6-7-4.8-7-9V6z" />
    <path d="m9 11.8 2.2 2.2 4-4.5" />
  </Icon>
);
export const IconSearch = (p: IconProps) => (
  <Icon {...p}>
    <circle cx="10.5" cy="10.5" r="6.5" />
    <path d="m15.5 15.5 5 5" />
  </Icon>
);
export const IconClose = (p: IconProps) => (
  <Icon {...p}>
    <path d="M6 6l12 12M18 6 6 18" />
  </Icon>
);
export const IconChevron = (p: IconProps) => (
  <Icon {...p}>
    <path d="m9 6 6 6-6 6" />
  </Icon>
);
/** Stands in for an item or a slot without a picture. */
export const IconHelm = (p: IconProps) => (
  <Icon {...p}>
    <path d="M5 20v-8a7 7 0 0 1 14 0v8h-4.5v-6h-5v6z" />
  </Icon>
);
