/** The top of every page, windows, and the loading, error and empty states. */
import { useEffect, type ReactNode } from "react";
import { useI18n } from "../i18n";
import { GUILD } from "./Banner";
import { IconCareful } from "./icons";

export const SITE = "Forever BiS";

/** The browser tab says where you are. */
export function useTitle(title?: string) {
  useEffect(() => {
    document.title = title ? `${title} – ${SITE}` : `${SITE} <${GUILD}>`;
  }, [title]);
}

/** The top of a page: its title on one side of the war banner, `children` on the other (under both on a phone). */
export function PageHead({ title, color, intro, children }: { title: string; color?: string; intro?: ReactNode; children?: ReactNode }) {
  useTitle(title);
  return (
    <header className="head">
      <div className="title">
        <h1 className="text-title" style={{ color }}>{title}</h1>
        {intro ? <div className="mt-1.5 max-w-[60ch] text-dim">{intro}</div> : null}
      </div>
      {children ? <div className="aside">{children}</div> : null}
    </header>
  );
}

/** A page made of one window. */
export function Window({ page, title, color, intro, children }: { page?: string; title: string; color?: string; mark?: ReactNode; intro?: ReactNode; children: ReactNode }) {
  return (
    <div data-page={page}>
      <PageHead title={title} color={color} intro={intro} />
      <div className="window">{children}</div>
    </div>
  );
}

export function Loading() {
  const { t } = useI18n();
  return <div className="py-6 text-dim" aria-busy="true" role="status">{t("state.loading")}</div>;
}

export function LoadError() {
  const { t } = useI18n();
  return (
    <div role="alert" className="max-w-prose py-6">
      <Careful>{t("state.error")}</Careful>
      <Retry />
    </div>
  );
}

/** The data came, but the page can't show it. */
export function Broken() {
  const { t } = useI18n();
  return (
    <div role="alert">
      <Window title={t("state.broken")}><p>{t("state.brokenWhy")}</p><Retry /></Window>
    </div>
  );
}

function Retry() {
  const { t } = useI18n();
  return <button type="button" className="button mt-4" onClick={() => window.location.reload()}>{t("state.retry")}</button>;
}

/** Something to know before reading on. Red is the Horde's colour here: a sign says it, not a colour alone. */
export function Careful({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <p className={`flex items-start gap-2 text-warn ${className}`}><IconCareful size={20} className="mt-0.5" /><span className="min-w-0">{children}</span></p>;
}

/** Nothing to show, and what to do about it. */
export function Empty({ children }: { children: ReactNode }) {
  return <div data-empty className="max-w-prose py-4 text-dim">{children}</div>;
}

export const ext = { target: "_blank", rel: "noopener noreferrer" } as const;

/** Of the pages that still have to change clothes. */
export function TitleBar({ title, color, mark, as: Heading = "h1", children }: { title: ReactNode; color?: string; mark: ReactNode; as?: "h1" | "h2"; children?: ReactNode }) {
  return (
    <header className="flex items-center gap-4">
      {mark}
      <div className="min-w-0"><Heading className="text-title" style={{ color }}>{title}</Heading>{children}</div>
    </header>
  );
}
