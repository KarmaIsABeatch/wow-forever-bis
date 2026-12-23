/** Where to go for this raider: the bosses that hold their missing BiS pieces. */
import { useMemo } from "react";
import { useI18n } from "../../i18n";
import { href } from "../../router";
import { findBoss, useSite } from "../../site";
import { ItemMini, useDate } from "../../ui";
import { targetsFor } from "../../../../shared/demand";
import type { CharacterData } from "../../../../shared/types";

export function Targets({ character }: { character: CharacterData }) {
  const { t, pick } = useI18n();
  const { items, loot, bis } = useSite();
  const date = useDate();
  const targets = useMemo(() => targetsFor(character.wishlist, items).filter((x) => x.bis.length).slice(0, 6), [character, items]);
  const spec = bis[character.specKey];
  return (
    <section data-targets>
      <h2 className="text-heading">{t("targets.title")}</h2>
      {targets.length ? (
        <ul className="list rows mt-3">
          {targets.map((x) => {
            const found = findBoss(loot, x.raid, x.boss);
            return found ? (
              <li key={`${x.raid}/${x.boss}`} className="flex items-center justify-between gap-3 px-3 py-2.5">
                <a href={href("loot", x.raid, x.boss)} className="tap group min-w-0 leading-snug">
                  <span className="block font-medium underline-offset-4 group-hover:underline">{pick(found.boss.name)}</span>
                  <span className="block text-[0.875rem] text-dim">{pick(found.raid.name)}</span>
                </a>
                <span className="flex shrink-0 gap-2">{x.bis.slice(0, 4).map((id) => <ItemMini key={id} id={id} size={36} />)}</span>
              </li>
            ) : null;
          })}
        </ul>
      ) : <p className="mt-2 text-dim">{t("targets.none")}</p>}
      {spec?.source ? (
        <p className="mt-3 text-[0.9375rem] text-dim">
          <a href={href("bis", character.specKey)} className="link">{t("targets.list", { spec: pick(spec.name) })}</a>
          {spec.source.updated ? <> {t("targets.updated", { source: spec.source.name, date: date(spec.source.updated) })}</> : null}
        </p>
      ) : null}
    </section>
  );
}
