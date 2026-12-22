/** SVG marks: the star, and the interface's icons (24×24, stroked). All decorative: the text beside them speaks. */
import { useId, type ReactNode } from "react";

/** The gold star raiders put over a target. Here it means best in slot, and nothing else. */
export function Star({ size = 22, className = "" }: { size?: number; className?: string }) {
  const id = useId();
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} className={`shrink-0 ${className}`} aria-hidden>
      <defs>
        <linearGradient id={id} x1="0.3" y1="0" x2="0.65" y2="1">
          <stop offset="0" stopColor="#fff6b8" />
          <stop offset="0.42" stopColor="var(--color-gold)" />
          <stop offset="1" stopColor="#c67f05" />
        </linearGradient>
      </defs>
      <path
        d="M12 1.9l3 6.7 7.3.8-5.4 4.9 1.5 7.2L12 17.9l-6.4 3.6 1.5-7.2L1.700 9.400l7.300-.8z"
        fill={`url(#${id})`} stroke="#2a1800" strokeWidth="1.6" strokeLinejoin="round" paintOrder="stroke"
      />
    </svg>
  );
}

/** The mark over the head of whoever has something for you. */
export function Quest({ size = 40, className = "" }: { size?: number; className?: string }) {
  const id = useId();
  return (
    <svg viewBox="0 0 24 40" width={size * 0.6} height={size} className={`shrink-0 ${className}`} aria-hidden>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="0.4">
          <stop offset="0" stopColor="#fff3a0" />
          <stop offset="0.4" stopColor="var(--color-gold)" />
          <stop offset="1" stopColor="#d08a00" />
        </linearGradient>
      </defs>
      <g fill={`url(#${id})`} stroke="#3a2200" strokeWidth="2" strokeLinejoin="round">
        <path d="M6.500 3.500Q12 1 17.500 3.500L15.200 25Q12 26.500 8.800 25z" />
        <circle cx="12" cy="33.500" r="4.300" />
      </g>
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

/** The stone that takes you home. */
export const IconHome = (p: IconProps) => (
  <Icon {...p}>
    <path d="M7.500 3.500h8.500l4.500 5.500-.8 8-5.200 4H8l-4.500-5V8.500z" />
    <path d="M12 12.200c0-.9 1.500-.9 1.500.3 0 1.700-3.200 1.900-3.200-.4 0-2.900 5.300-3.200 5.300.6 0 4.500-7.300 4.300-7.300-.7 0-2.300 1.600-3.900 3.700-4.200" />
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
export const IconStar = (p: IconProps) => (
  <Icon {...p}>
    <path d="m12 3 2.700 5.900 6.400.7-4.800 4.300 1.400 6.300L12 17l-5.700 3.200 1.400-6.300-4.800-4.300 6.400-.7z" />
  </Icon>
);
export const IconSkull = (p: IconProps) => (
  <Icon {...p}>
    <path d="M12 3a8 8 0 0 0-8 8c0 2.700 1.300 4.700 3.200 5.900V20h9.600v-3.100C18.700 15.700 20 13.700 20 11a8 8 0 0 0-8-8Z" />
    <path d="M10.200 20v-2M13.800 20v-2M12 13.200l-.9 1.900h1.800z" />
    <circle cx="8.700" cy="11" r="1.500" /><circle cx="15.300" cy="11" r="1.500" />
  </Icon>
);
/** A raider's place in the group: shield, cross, sword. */
export const IconTank = (p: IconProps) => (
  <Icon {...p}>
    <path d="M12 3.200 19 5.800v5.700c0 4.200-2.900 7.400-7 9.200-4.100-1.800-7-5-7-9.200V5.800z" />
  </Icon>
);
export const IconHealer = (p: IconProps) => (
  <Icon {...p}>
    <path d="M9.200 4h5.600v5.200H20v5.600h-5.200V20H9.200v-5.200H4V9.200h5.200z" />
  </Icon>
);
export const IconDamage = (p: IconProps) => (
  <Icon {...p}>
    <path d="M19.500 4.500 9 15M19.500 4.500l-4.800.7-8.200 8.200 4.100 4.100 8.200-8.200zM5 12l7 7M8.300 15.700 4.500 19.500" />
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
