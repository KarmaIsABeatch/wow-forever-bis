/** Windows with their title, and the loading, error and empty states. */
import { useEffect, type ReactNode } from "react";
import { useI18n } from "../i18n";
import { IconSkull } from "./icons";

export function Loading() {
  const { t } = useI18n();
  return <div className="py-16 text-dim" aria-busy="true" role="status">{t("state.loading")}</div>;
}

export function LoadError() {
  const { t } = useI18n();
  return (
    <div role="alert" className="max-w-prose py-16">
      <p>{t("state.error")}</p>
      <Retry />
    </div>
  );
}

/** The data came, but the page can't show it. */
export function Broken() {
  const { t } = useI18n();
  return (
    <div role="alert">
      <Window title={t("state.broken")} mark={<IconSkull />} intro={t("state.brokenWhy")}><Retry /></Window>
    </div>
  );
}

function Retry() {
  const { t } = useI18n();
  return <button type="button" className="button mt-4" onClick={() => window.location.reload()}>{t("state.retry")}</button>;
}

/** Nothing to show, and what to do about it. */
export function Empty({ children }: { children: ReactNode }) {
  return <div data-empty className="max-w-prose py-8 text-dim">{children}</div>;
}

export const SITE = "Forever BiS";

/** The browser tab says where you are. */
export function useTitle(title?: string) {
  useEffect(() => {
    document.title = title ? `${title} – ${SITE}` : `${SITE} <Minuit>`;
  }, [title]);
}
/** The top of a window: a round portrait on its corner, the title in yellow. */
export function TitleBar({ title, color, mark, as: Heading = "h1", children }: { title: ReactNode; color?: string; mark: ReactNode; as?: "h1" | "h2"; children?: ReactNode }) {
  return (
    <header className="titlebar">
      <span className="medallion">{mark}</span>
      <div className="min-w-0">
        <Heading className="text-title" style={{ color }}>{title}</Heading>
        {children}
      </div>
    </header>
  );
}

/** One page, one window of the game. `intro`: a sentence under the title. */
export function Window({ page, title, color, mark, intro, children }: { page?: string; title: string; color?: string; mark: ReactNode; intro?: ReactNode; children: ReactNode }) {
  useTitle(title);
  return (
    <div data-page={page} className="window">
      <TitleBar title={title} color={color} mark={mark}>{intro ? <p className="mt-0.5 max-w-[80ch] text-dim">{intro}</p> : null}</TitleBar>
      <div className="window-body">{children}</div>
    </div>
  );
}

export const ext = { target: "_blank", rel: "noopener noreferrer" } as const;
