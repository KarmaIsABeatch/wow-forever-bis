/** Page titles and the loading, error and empty states. */
import { useEffect, type ReactNode } from "react";
import { useI18n } from "../i18n";

export function Loading() {
  const { t } = useI18n();
  return <div className="py-16 text-haze" aria-busy="true" role="status">{t("state.loading")}</div>;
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
    <div role="alert" className="page pt-6 lg:pt-10">
      <PageTitle title={t("state.broken")}>{t("state.brokenWhy")}</PageTitle>
      <Retry />
    </div>
  );
}

function Retry() {
  const { t } = useI18n();
  return <button type="button" className="button mt-4" onClick={() => window.location.reload()}>{t("state.retry")}</button>;
}

/** Nothing to show, and what to do about it. */
export function Empty({ children }: { children: ReactNode }) {
  return <div data-empty className="max-w-prose py-8 text-haze">{children}</div>;
}

/** The browser tab says where you are. */
export function useTitle(title?: string) {
  useEffect(() => {
    document.title = title ? `${title} – Minuit` : "Minuit";
  }, [title]);
}

export function PageTitle({ title, color, children }: { title: string; color?: string; children?: ReactNode }) {
  useTitle(title);
  return (
    <header className="mb-8">
      <h1 className="text-title" style={{ color }}>{title}</h1>
      {children ? <p className="mt-2 max-w-prose text-haze">{children}</p> : null}
    </header>
  );
}

export const ext = { target: "_blank", rel: "noopener noreferrer" } as const;
