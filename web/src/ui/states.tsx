/** Page titles and the loading, error and empty states. */
import type { ReactNode } from "react";
import { useI18n } from "../i18n";

export function Loading() {
  const { t } = useI18n();
  return <div className="py-16 text-haze" aria-busy="true">{t("common.loading")}</div>;
}
export function LoadError() {
  const { t } = useI18n();
  return <div role="alert" className="py-16 text-loss">{t("common.error")}</div>;
}
export function Empty({ children }: { children: ReactNode }) {
  return <p data-empty className="py-10 text-haze">{children}</p>;
}

export function PageTitle({ title, sub }: { title: string; sub?: ReactNode }) {
  return (
    <div className="mb-6">
      <h1 className="text-[1.875rem] leading-tight text-moonlight sm:text-[2.125rem]">{title}</h1>
      {sub ? <p className="mt-1 max-w-3xl text-haze">{sub}</p> : null}
    </div>
  );
}

export const ext = { target: "_blank", rel: "noopener noreferrer" } as const;
