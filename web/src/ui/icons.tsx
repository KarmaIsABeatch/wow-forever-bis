/** SVG marks: the star, and the interface's icons (24×24, stroked). All decorative: the text beside them speaks. */
import { useId, type ReactNode } from "react";

/** The gold star raiders put over a target. Here it means best in slot, and nothing else. */
export function Star({ size = 22, className = "" }: { size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} className={`shrink-0 ${className}`} aria-hidden>
      <path d="m12 1.500 3.200 6.800 7.300.9-5.400 5.100 1.400 7.400L12 18.100l-6.500 3.600 1.400-7.400L1.500 9.200l7.300-.9z" fill="var(--star)" />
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
/** Better, worse, careful: shapes, so that no colour has to say it alone. */
export const MarkUp = ({ size = 10 }: IconProps) => <svg viewBox="0 0 10 10" width={size} height={size} className="inline-block shrink-0" aria-hidden><path d="M5 1 9.500 9h-9z" fill="currentColor" /></svg>;
export const MarkDown = ({ size = 10 }: IconProps) => <svg viewBox="0 0 10 10" width={size} height={size} className="inline-block shrink-0" aria-hidden><path d="M5 9 .5 1h9z" fill="currentColor" /></svg>;
export const IconCareful = (p: IconProps) => (
  <Icon {...p}>
    <path d="M12 3.500 22 20.500H2z" />
    <path d="M12 10v4.500M12 17.500v.1" />
  </Icon>
);

/** The shape of what belongs in a slot, as the game shows an empty one. By slot, without its number. */
const SLOTS: Record<string, string> = {
  head: "M4.500 21v-9.500C4.500 6.500 7.500 3 12 3s7.500 3.500 7.500 8.500V21h-5v-6.500h2.700V12H6.800v2.500h2.700V21z",
  neck: "M4 2.500h2.400c0 5 2 8.500 5.600 8.500s5.600-3.500 5.600-8.500H20c0 5.800-2.300 9.600-6 10.700l2.500 3.300L12 22l-4.500-5.500L10 13.200C6.300 12.100 4 8.300 4 2.500z",
  shoulder: "M2.500 17.500C2.500 10 7 5.500 13 5.500c5 0 8.500 3.500 8.500 9.500l-4 1.500c-.4-2.500-1.800-4-4-4-3 0-5 2.500-5 7zM6 4l3.500 1.500L6.500 8z",
  back: "M8 2.500h8l1.500 3.500 3.500 15-4.500-1.500L12 21.500l-4.500-2L3 21 6.500 6z",
  chest: "M7 2.500 9.500 5h5L17 2.500l5 4L19 11v10.500H5V11L2 6.500z",
  wrist: "M7 3h10l2 18H5zM7.200 7.500l-.3 2.500h10.200l-.3-2.500zM6.500 14l-.3 2.500h11.600l-.3-2.500z",
  hands: "M7.500 21.500v-4.500L3.500 11.500l2-1.500 2.500 2V4.500h2.500V10h.7V2.500h2.600V10h.7V3.500H17V10.500h.7V6H20v9l-2.500 6.500z",
  waist: "M1.500 8.500H8V6.500h8v2h6.500v7H16v2H8v-2H1.500zM10.200 9v6h3.600V9z",
  legs: "M5.500 2.500h13L20.500 21.500h-5.700L12 10.500 9.200 21.500H3.500z",
  feet: "M7 2.500h7.500V13l5.500 3.500c1 .7 1.500 1.700 1.500 5H7z",
  finger: "M8.500 2h7l2.200 3.200-2.200 2.700a7.200 7.200 0 1 1-7 0L6.300 5.200zM12 9.700a4.500 4.500 0 1 0 0 9 4.500 4.500 0 0 0 0-9z",
  trinket: "M12 1.500 15 6l5.500.5-1.500 5.500 1.500 5.500L15 18l-3 4.500L9 18l-5.500-.5L5 12 3.500 6.500 9 6zM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z",
  main_hand: "m21.500 2.500-.8 5-9.500 9.500 1.800 1.800-1.700 1.700-2.600-2.600-3.900 3.900-2.700-2.700L6 15.200l-2.600-2.600 1.700-1.700 1.900 1.800 9.500-9.500z",
  off_hand: "M12 2l8.500 3v6.500c0 5-3.500 8.500-8.500 10.500-5-2-8.500-5.500-8.500-10.500V5zM12 5.200v13.400c3.400-1.600 5.500-4 5.500-7.300V7.100z",
  ranged: "M5 2.500C14 3.500 20.500 10 21.500 19l-2.300.3c-.4-3-1.500-5.700-3.300-8L6.500 20.700l1 1-1.500 1.500-3.700-1.500L.8 18l1.500-1.500 1 1 9.400-9.400C10.400 6.300 7.700 5.200 4.700 4.800z",
};
export function SlotGlyph({ slot, size = 24, className = "" }: IconProps & { slot: string }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} className={`shrink-0 ${className}`} fill="currentColor" fillRule="evenodd" aria-hidden>
      <path d={SLOTS[slot.replace(/_\d$/, "")] ?? SLOTS.trinket} />
    </svg>
  );
}

/** One sign per class, for a raider the game gives no picture of. Drawn here, by class id. */
const CLASS_SIGNS: Record<number, string> = {
  1: "M2 2l3.500.7L12 9.200l6.500-6.500L22 2l-.7 3.500L14.800 12l3 3 1.700-1 1 1-2 2.300 2.700 2.700-1.500 1.500-2.700-2.700-2.300 2-1-1 1-1.700-2.700-2.700-2.700 2.700 1 1.700-1 1-2.300-2-2.700 2.700L2.800 20l2.700-2.700-2-2.300 1-1 1.700 1 3-3L2.700 5.500z",
  2: "M5.500 2.500h13L21 6.500l-2.500 4h-5V22h-3V10.500h-5L3 6.500z",
  3: "M5 2.500C14 3.500 20.500 10 21.500 19l-2.300.3c-.4-3-1.500-5.700-3.300-8L6.500 20.700l1 1-1.500 1.500-3.700-1.500L.8 18l1.500-1.500 1 1 9.400-9.400C10.400 6.300 7.700 5.200 4.700 4.800z",
  4: "M12 22.500 8.800 17V8h6.400v9zM5.500 5.500h13V8h-13zM10.800 1h2.400v4.500h-2.400z",
  5: "M12 1l2.300 8.700L23 12l-8.700 2.300L12 23l-2.300-8.700L1 12l8.700-2.300z",
  7: "M14 1.500 4.500 13.500h6L9 22.500l10.500-13h-6.800z",
  8: "M12.500 1.500c.5 4.500 6 6.500 6 13a6.500 6.500 0 0 1-13 0c0-3 1.700-4.700 2.800-6.500.4 1.700 1 2.700 2.200 3.200C10 7.500 10.500 4.500 12.500 1.500zM12 14c-1.300 1.300-2 2.200-2 3.600a2 2 0 0 0 4 0c0-1.400-.7-2.300-2-3.600z",
  9: "M2 2c.5 4 2.500 5.500 5 6 1.500-.7 3-1 5-1s3.500.3 5 1c2.500-.5 4.500-2 5-6 1 5.500-.5 9-3.500 10.500L17 17l-2 1v3.500H9V18l-2-1-1.500-4.500C2.500 11 1 7.500 2 2zM8 11.500l.7 2.500 2.300.5zM16 11.500l-3 3 2.300-.5z",
  11: "M12 11.500c3.500 0 6.500 3.500 6.500 7 0 2-1.500 3-3.200 3-1.300 0-2-.6-3.300-.6s-2 .6-3.300.6c-1.700 0-3.200-1-3.200-3 0-3.500 3-7 6.500-7zM3.700 8.500c1.400 0 2.500 1.500 2.500 3.200S5.300 14.500 4 14.500s-2.500-1.400-2.500-3.100 1-2.900 2.200-2.900zM20.300 8.500c1.200 0 2.200 1.200 2.200 2.900s-1.200 3.100-2.500 3.100-2.200-1.100-2.200-2.800 1.100-3.200 2.500-3.200zM8.700 2.500c1.500 0 2.600 1.700 2.600 3.700s-1 3.300-2.400 3.300-2.700-1.600-2.700-3.600 1.100-3.400 2.500-3.400zM15.300 2.500c1.400 0 2.500 1.400 2.500 3.400s-1.300 3.600-2.700 3.600-2.400-1.300-2.400-3.300 1.100-3.700 2.600-3.700z",
};
export function ClassSign({ classId, size = 24, className = "" }: IconProps & { classId: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} className={`shrink-0 ${className}`} fill="currentColor" fillRule="evenodd" aria-hidden>
      <path d={CLASS_SIGNS[classId] ?? CLASS_SIGNS[1]} />
    </svg>
  );
}
