/** A raider's identity: role icon, name in class colour, spec. */
import type { ReactNode } from "react";
import type { Role } from "../../../shared/types";
import { classColor } from "../../../shared/colors";
import { useI18n } from "../i18n";
import { href } from "../router";

export function RoleIcon({ role, className = "" }: { role: Role; className?: string }) {
  const { t } = useI18n();
  const paths: Record<Role, ReactNode> = {
    tank: <path d="M8 1.5 13.5 3.5v4.2c0 3.3-2.3 5.7-5.5 6.8C4.8 13.4 2.5 11 2.5 7.7V3.5Z" />,
    healer: <path d="M6.3 2h3.4v4.3H14v3.4H9.7V14H6.3V9.7H2V6.3h4.3Z" />,
    dps: <path d="M12.8 1.5h1.7v1.7L7.6 10.1l1.6 1.6-1.2 1.2-1.4-1.4-2.4 2.4-1.5-1.5 2.4-2.4-1.4-1.4 1.2-1.2 1.6 1.6Z" />,
  };
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" className={`inline-block shrink-0 fill-haze ${className}`} role="img" aria-label={t(`role.${role}`)}>
      <title>{t(`role.${role}`)}</title>
      {paths[role]}
    </svg>
  );
}

export function specLabel(t: (k: string) => string, spec: string) {
  if (!spec) return "";
  const key = `spec.${spec}`;
  const v = t(key);
  return v === key ? spec : v;
}

/** A raider's name in their class colour, linked to their page, with role and spec below. */
export function RaiderName({ raider, sub = true }: { raider: { key: string; name: string; cls: string; spec: string; role: Role }; sub?: boolean }) {
  const { t } = useI18n();
  return (
    <a href={href("raider", raider.key)} className="group block min-w-0 rounded-sm" title={raider.name}>
      <span className="block truncate font-medium group-hover:underline" style={{ color: classColor(raider.cls) }}>
        {raider.name}
      </span>
      {sub ? (
        <span className="flex items-center gap-1.5 text-[13px] leading-tight text-haze">
          <RoleIcon role={raider.role} />
          <span className="truncate">{[specLabel(t, raider.spec), t(`class.${raider.cls}`)].filter(Boolean).join(" · ")}</span>
        </span>
      ) : null}
    </a>
  );
}
