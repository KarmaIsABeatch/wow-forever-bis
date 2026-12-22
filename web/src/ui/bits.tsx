/** Small pieces used on several pages: raiders, BiS marks, gains, filters. */
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode, type RefObject } from "react";
import { useI18n } from "../i18n";
import { href } from "../router";
import { useSite } from "../site";
import { classColor } from "../../../shared/colors";
import { CLASSES } from "../../../shared/gamedata";
import type { RosterEntry } from "../../../shared/types";
import { Moon } from "./icons";

/** An element's width, kept up to date: charts draw at the size they are shown. */
export function useWidth<T extends HTMLElement>(): [RefObject<T | null>, number] {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => {
      const style = getComputedStyle(el);
      setWidth(Math.floor(el.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)));
    };
    read();
    const watch = new ResizeObserver(read);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  return [ref, width];
}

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
      className="inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border bg-panel-2 font-display font-semibold"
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
        {children ? <span className="block text-[0.875rem] leading-snug text-haze">{children}</span> : null}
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

/** The moon's one meaning on this site. */
export function BisMark({ children, className = "" }: { children?: ReactNode; className?: string }) {
  const { t } = useI18n();
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap font-medium text-moon ${className}`}>
      <Moon value={100} size={13} />
      {children ?? t("bis.short")}
    </span>
  );
}

/** "3 / 16 BiS", with the moon lit to match. `bare` leaves out the word, for columns whose title has it. */
export function BisCount({ worn, total, size = 20, bare = false }: { worn: number; total: number; size?: number; bare?: boolean }) {
  const { t } = useI18n();
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap tabular-nums">
      <Moon value={total ? (worn / total) * 100 : 0} size={size} />
      <span>
        <span aria-hidden>{worn}<span className="text-haze"> / {total}{bare ? "" : ` ${t("bis.short")}`}</span></span>
        <span className="sr-only">{t("bis.worn", { worn, total })}</span>
      </span>
    </span>
  );
}

/** How many BiS pieces, against the longest bar of the list. The number is always written beside it. */
export function Bar({ share }: { share: number }) {
  return (
    <span className="block h-2.5 w-full" aria-hidden>
      <span className="block h-full rounded-r-[4px] bg-moon/85" style={{ width: `max(3px, ${share * 100}%)` }} />
    </span>
  );
}

/** How much better the whole gear gets. Null: some stats aren't known yet, or (`offHand`) it needs a one-hander first. */
export function Gain({ value, offHand = false, className = "" }: { value: number | null; offHand?: boolean; className?: string }) {
  const { t, pct } = useI18n();
  if (value === null) return <span className={`text-haze ${className}`}>{t(offHand ? "gain.offHand" : "gain.unknown")}</span>;
  if (value <= 0) return <span className={`text-haze ${className}`}>{t("gain.none")}</span>;
  return <span className={`whitespace-nowrap font-medium tabular-nums text-gain ${className}`}>{pct(value, true)}</span>;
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
