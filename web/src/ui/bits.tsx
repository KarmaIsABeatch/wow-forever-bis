/** Small pieces used on several pages: raiders, BiS marks, gains, filters. */
import { Fragment, useEffect, useState, type ReactNode } from "react";
import { useI18n } from "../i18n";
import { href } from "../router";
import { useSite } from "../site";
import { classColor } from "../../../shared/colors";
import { CLASSES } from "../../../shared/gamedata";
import type { RosterEntry } from "../../../shared/types";
import { Moon } from "./icons";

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
export function RaiderLink({ raider, size, children }: { raider: RosterEntry; size?: number; children?: ReactNode }) {
  return (
    <a href={href("character", raider.id)} className="group/raider inline-flex min-w-0 items-center gap-2.5 rounded">
      {size ? <Avatar raider={raider} size={size} /> : null}
      <span className="min-w-0">
        <span className="font-medium underline-offset-4 group-hover/raider:underline" style={{ color: classColor(raider.classId) }}>{fullName(raider)}</span>
        {children ? <span className="block text-[0.875rem] leading-snug text-haze">{children}</span> : null}
      </span>
    </a>
  );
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

/** "3 of 16", with the moon lit to match. */
export function BisCount({ worn, total, size = 20 }: { worn: number; total: number; size?: number }) {
  const { t } = useI18n();
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap tabular-nums">
      <Moon value={total ? (worn / total) * 100 : 0} size={size} />
      <span>
        <span aria-hidden>{worn}<span className="text-haze"> / {total}</span></span>
        <span className="sr-only">{t("bis.worn", { worn, total })}</span>
      </span>
    </span>
  );
}

/** How much better the whole gear gets. Null: nobody knows the item's stats yet. */
export function Gain({ value, className = "" }: { value: number | null; className?: string }) {
  const { t, pct } = useI18n();
  if (value === null) return <span className={`text-haze ${className}`}>{t("gain.unknown")}</span>;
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
        <button key={o.value} type="button" className="chip" aria-pressed={o.value === value} onClick={() => onChange(o.value)}>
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
