/** Everything worth getting for one raider, in raids and outside, BiS first. */
import { useState } from "react";
import { useI18n } from "../../i18n";
import { useSite } from "../../site";
import { BisMark, Choices, Empty, Gain, ItemLink, ItemMini, Sources } from "../../ui";
import { needsOneHander } from "../../../../shared/demand";
import type { CharacterData, Item } from "../../../../shared/types";

const PLACES = ["all", "raid", "elsewhere"] as const;
const FIRST = 12;
const fromRaid = (item: Item | undefined) => !!item?.sources?.some((s) => s.type === "raid");

export function Upgrades({ character }: { character: CharacterData }) {
  const { t } = useI18n();
  const { items } = useSite();
  const [place, setPlace] = useState<(typeof PLACES)[number]>("all");
  const [all, setAll] = useState(false);
  const list = character.wishlist.filter((w) => place === "all" || fromRaid(items[w.itemId]) === (place === "raid"));
  return (
    <section>
      <h2 className="text-heading">{t("up.title")}</h2>
      <p className="mt-1 max-w-prose text-dim">{t("up.how")}</p>
      <div className="mt-3">
        <Choices label={t("up.place")} value={place} onChange={setPlace} options={PLACES.map((p) => ({ value: p, label: t(`up.${p}`) }))} />
      </div>
      {list.length ? (
        <ul className="list rows mt-3">
          {(all ? list : list.slice(0, FIRST)).map((w) => (
            <li key={w.itemId} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 px-3 py-2.5 xl:grid-cols-[minmax(0,1fr)_8.5rem_11rem]">
              <ItemLink id={w.itemId} size={44}><span>{t(`slot.${w.slot}`)}. </span><Sources item={items[w.itemId]} /></ItemLink>
              <span className="hidden items-center gap-2 text-[0.9375rem] text-dim xl:flex">
                {w.replaces.length ? <>{t("up.replaces")} {w.replaces.map((id) => <ItemMini key={id} id={id} size={32} />)}</> : null}
              </span>
              <span className="flex flex-col items-end gap-x-4 gap-y-0.5 text-right sm:flex-row sm:items-center sm:justify-end">
                {w.isBis ? <BisMark /> : null}
                {w.isBis && w.gain !== null && w.gain <= 0 ? null : <Gain value={w.gain} offHand={needsOneHander(w, items[w.itemId])} />}
              </span>
            </li>
          ))}
        </ul>
      ) : <Empty>{t("up.none")}</Empty>}
      {!all && list.length > FIRST ? <button type="button" className="button button-quiet mt-4" onClick={() => setAll(true)}>{t("list.all", { n: list.length })}</button> : null}
    </section>
  );
}
