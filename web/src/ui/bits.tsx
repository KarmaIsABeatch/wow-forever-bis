/** Small pieces used on several pages: raiders, BiS marks, gains, filters. */
import { Fragment, useEffect, useMemo, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { useI18n } from "../i18n";
import { href } from "../router";
import { useSite } from "../site";
import { classColor } from "../../../shared/colors";
import { CLASSES } from "../../../shared/gamedata";
import type { RosterEntry } from "../../../shared/types";
import { MarkUp, Star } from "./icons";

/** True while the screen matches, e.g. "(width >= 64rem)". */
export function useMedia(query: string): boolean {
  const media = useMemo(() => window.matchMedia(query), [query]);
  return useSyncExternalStore(
    (on) => {
      media.addEventListener("change", on);
      return () => media.removeEventListener("change", on);
    },
    () => media.matches,
  );
}

/** Someone who asked their device for less movement gets none. */
export const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** A text whose {blanks} are filled with elements, e.g. links. */
export function Rich({ text, parts }: { text: string; parts: Record<string, ReactNode> }) {
  return (
    <>
      {text.split(/\{(\w+)\}/).map((s, i) => <Fragment key={i}>{i % 2 ? parts[s] : s}</Fragment>)}
    </>
  );
}

// ---- Raiders ---------------------------------------------------------------------

export const fullName = (r: { name: string; surname: string }) => `${r.name} ${r.surname}`.trim();

/** A raider's portrait: round, so people and items never look alike. */
export function Avatar({ raider, size = 32 }: { raider: { name: string; classId: number; avatar?: string }; size?: number }) {
  const [broken, setBroken] = useState(false);
  const color = classColor(raider.classId);
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border-2 bg-item font-medium"
      style={{ width: size, height: size, borderColor: color, color, fontSize: size * 0.5 }}
      aria-hidden
    >
      {raider.avatar && !broken ? (
        <img src={raider.avatar} alt="" width={size} height={size} loading="lazy" decoding="async" className="h-full w-full object-cover" onError={() => setBroken(true)} />
      ) : (
        raider.name.slice(0, 1)
      )}
    </span>
  );
}

/** The same portrait, filling a window's medallion. */
export function Portrait({ raider }: { raider: { name: string; classId: number; avatar?: string } }) {
  const [broken, setBroken] = useState(false);
  return raider.avatar && !broken
    ? <img src={raider.avatar} alt="" width={84} height={84} decoding="async" onError={() => setBroken(true)} />
    : <span className="font-display text-[2.25rem] font-bold" style={{ color: classColor(raider.classId) }} aria-hidden>{raider.name.slice(0, 1)}</span>;
}

/** "Holy Priest" / "Prêtre Sacré". */
export function useSpecName() {
  const { t, pick } = useI18n();
  const { bis } = useSite();
  return (specKey: string, classId: number) => {
    const spec = pick(bis[specKey]?.name);
    const cls = pick(CLASSES[classId]?.name);
    return spec ? t("spec.of", { spec, class: cls }) : cls;
  };
}

/** Name in the class colour, linked to the raider's page. */
export function RaiderLink({ raider, size, children, className = "tap" }: { raider: RosterEntry; size?: number; children?: ReactNode; className?: string }) {
  return (
    <a href={href("character", raider.id)} className={`group/raider inline-flex min-w-0 items-center gap-2.5 rounded ${className}`}>
      {size ? <Avatar raider={raider} size={size} /> : null}
      <span className="min-w-0">
        <span className="font-medium underline-offset-4 group-hover/raider:underline" style={{ color: classColor(raider.classId) }}>{fullName(raider)}</span>
        {children ? <span className="block text-[0.875rem] leading-snug text-dim">{children}</span> : null}
      </span>
    </a>
  );
}

/** "Last read 3 days ago", for a raider Blizzard couldn't give us lately. */
export function Stale({ raider, className = "" }: { raider: RosterEntry; className?: string }) {
  const { t } = useI18n();
  return raider.stale ? <span className={`block text-warn ${className}`}>{t("raiders.stale")} <TimeAgo iso={raider.updatedAt} /></span> : null;
}

// ---- Best in slot --------------------------------------------------------------------

/** The star's one meaning on this site. */
export function BisMark({ children, className = "" }: { children?: ReactNode; className?: string }) {
  const { t } = useI18n();
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap font-medium text-star ${className}`}>
      <Star size={16} />
      {children ?? t("bis.short")}
    </span>
  );
}

/** "3 / 16 BiS". `bare` leaves out the word, for columns whose title has it. */
export function BisCount({ worn, total, size = 18, bare = false }: { worn: number; total: number; size?: number; bare?: boolean }) {
  const { t } = useI18n();
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap tabular-nums">
      <Star size={size} className={worn ? "" : "opacity-35 grayscale"} />
      <span>
        <span aria-hidden>{worn}<span className="text-dim"> / {total}{bare ? "" : ` ${t("bis.short")}`}</span></span>
        <span className="sr-only">{t("bis.worn", { worn, total })}</span>
      </span>
    </span>
  );
}

/** The way to a full set: a plate per BiS piece, gold once worn. For a whole guild, a plate per twentieth. */
export function BisBar({ worn, total, className = "" }: { worn: number; total: number; className?: string }) {
  const { t, num } = useI18n();
  const plates = Math.min(total, 20);
  const gold = total ? Math.floor((worn / total) * plates + 1e-9) : 0;
  return (
    <div className={className}>
      <p className="flex items-center gap-2 text-[1.0625rem]"><Star size={20} />{t("bis.worn", { worn: num(worn), total: num(total) })}</p>
      <div className="plates mt-2" style={{ "--n": plates } as CSSProperties} aria-hidden>
        {Array.from({ length: plates }, (_, i) => <i key={i} data-worn={i < gold || undefined} />)}
      </div>
    </div>
  );
}

/** A row of a damage meter: the more BiS pieces, the longer the bar. The number is always written beside or on it. */
export function Meter({ share, children, className = "" }: { share: number; children: ReactNode; className?: string }) {
  return (
    <span className={`bar min-h-11 lg:min-h-9 ${className}`}>
      {share > 0 ? <span className="fill bg-metal" style={{ width: `max(6px, ${share * 100}%)` }} aria-hidden /> : null}
      <span className="text flex min-h-[inherit] items-center gap-2.5 px-3 py-1 leading-tight">{children}</span>
    </span>
  );
}

/** How much better the whole gear gets. Null: some stats aren't known yet, or (`offHand`) it needs a one-hander first. */
export function Gain({ value, offHand = false, className = "" }: { value: number | null; offHand?: boolean; className?: string }) {
  const { t, pct } = useI18n();
  if (value === null) return <span className={`whitespace-nowrap text-dim ${className}`}>{t(offHand ? "gain.offHand" : "gain.unknown")}</span>;
  if (value <= 0) return <span className={`whitespace-nowrap text-dim ${className}`}>{t("gain.none")}</span>;
  return <span className={`inline-flex items-center gap-1 whitespace-nowrap font-medium text-gain ${className}`}><MarkUp />{pct(value, true)}</span>;
}

// ---- Choices --------------------------------------------------------------------------

/** One choice among a few, as buttons that wrap. */
export function Choices<T extends string>({ label, value, options, onChange }: {
  label: string;
  value: T;
  options: { value: T; label: ReactNode }[];
  onChange: (v: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
      {options.map((o) => (
        <button key={o.value} type="button" data-pick={o.value} className="chip" aria-pressed={o.value === value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

// ---- Time ------------------------------------------------------------------------------

const STEPS: [Intl.RelativeTimeFormatUnit, number][] = [["day", 86400], ["hour", 3600], ["minute", 60]];

/** "2 hours ago", kept up to date while the page is open. */
export function TimeAgo({ iso }: { iso: string }) {
  const { lang } = useI18n();
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);
  const seconds = Math.max(0, (now - Date.parse(iso)) / 1000);
  const [unit, size] = STEPS.find(([, s]) => seconds >= s) ?? ["minute", 60];
  const text = new Intl.RelativeTimeFormat(lang, { numeric: "auto" }).format(-Math.floor(seconds / size), unit);
  return <time dateTime={iso} title={new Date(iso).toLocaleString(lang)}>{text}</time>;
}

export function useDate() {
  const { lang } = useI18n();
  return (iso: string, options: Intl.DateTimeFormatOptions = { day: "numeric", month: "long", year: "numeric" }) => new Date(iso).toLocaleDateString(lang, options);
}
