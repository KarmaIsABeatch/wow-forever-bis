/** BiS lists: every spec by class (#/bis), and one spec's guide slot by slot with who wears what (#/bis/<spec>). */
import { useMemo } from "react";
import { useData } from "../data";
import { useI18n } from "../i18n";
import { href, setQuery, useRoute } from "../router";
import { useSite } from "../site";
import { Avatar, BisCount, Choices, Empty, ext, ItemLink, PageTitle, RaiderLink, Rich, Sources, useDate, useSpecName } from "../ui";
import { classColor } from "../../../shared/colors";
import { topFor } from "../../../shared/compare";
import { CLASSES } from "../../../shared/gamedata";
import { slotStatus } from "../../../shared/lists";
import type { SpecBis, TopGearFile } from "../../../shared/types";

const FACES = 5;

export function Bis({ spec }: { spec?: string }) {
  const { t } = useI18n();
  const { bis } = useSite();
  if (!spec) return <AllSpecs />;
  return (
    <div data-page="bis-spec" className="page pt-6 lg:pt-10">
      {bis[spec] ? <SpecList key={spec} spec={spec} guide={bis[spec]} /> : (
        <>
          <PageTitle title={t("bis.unknown")} />
          <Empty><p>{t("bis.unknownWhy")}</p><a href={href("bis")} className="button mt-4">{t("bis.all")}</a></Empty>
        </>
      )}
    </div>
  );
}

function AllSpecs() {
  const { t, pick } = useI18n();
  const { bis, roster } = useSite();
  return (
    <div data-page="bis" className="page pt-6 lg:pt-10">
      <PageTitle title={t("nav.bis")}>{t("bis.intro")}</PageTitle>
      <div className="grid gap-x-12 gap-y-10 sm:grid-cols-2 xl:grid-cols-3">
        {Object.entries(CLASSES).map(([id, cls]) => (
          <section key={id}>
            <h2 className="text-heading" style={{ color: classColor(Number(id)) }}>{pick(cls.name)}</h2>
            <ul className="rows mt-1">
              {Object.entries(bis).filter(([, s]) => s.classId === Number(id)).map(([key, s]) => {
                const players = roster.filter((r) => r.specKey === key);
                return (
                  <li key={key}>
                    <a href={href("bis", key)} className="group flex min-h-15 items-center justify-between gap-4 py-2">
                      <span className="leading-snug">
                        <span className="block font-medium underline-offset-4 group-hover:underline">{pick(s.name)}</span>
                        <span className="block text-[0.875rem] text-haze">{players.length ? t("raiders.count", { n: players.length }) : t("bis.nobody")}</span>
                      </span>
                      <span className="flex -space-x-2">{players.slice(0, FACES).map((r) => <Avatar key={r.id} raider={r} size={32} />)}</span>
                    </a>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}

function SpecList({ spec, guide }: { spec: string; guide: SpecBis }) {
  const { t, pick, pct } = useI18n();
  const { roster, raiders, demand, items } = useSite();
  const { query } = useRoute();
  const { data: top } = useData<TopGearFile>("top-gear.json");
  const specName = useSpecName();
  const date = useDate();
  const chosen = guide.lists[Number(query.get("list"))] ? Number(query.get("list")) : 0;
  const list = guide.lists[chosen];
  const main = useMemo(() => new Set(guide.lists[0]?.slots.map((s) => s.itemId)), [guide]);
  const players = roster.filter((r) => r.specKey === spec).sort((a, b) => b.bisWorn - a.bisWorn || (b.ilvl ?? 0) - (a.ilvl ?? 0));
  const source = guide.source;
  return (
    <>
      <PageTitle title={specName(spec, guide.classId)} color={classColor(guide.classId)}>
        {source ? (
          <Rich
            text={t("bis.from")}
            parts={{ source: <a href={source.url} className="link" {...ext}>{[source.name, source.list].filter(Boolean).join(", ")}</a>, date: source.updated ? date(source.updated) : "" }}
          />
        ) : null}
      </PageTitle>
      <div className="grid items-start gap-x-14 gap-y-12 lg:grid-cols-[minmax(0,1fr)_19rem]">
        <div>
          {guide.lists.length > 1 ? (
            <Choices
              label={t("bis.lists")}
              value={String(chosen)}
              onChange={(v) => setQuery({ list: v === "0" ? null : v })}
              options={guide.lists.map((l, i) => ({ value: String(i), label: pick(l.name) }))}
            />
          ) : null}
          {list ? (
            <ul data-list={chosen} className="rows mt-2">
              {list.slots.map(({ slot, itemId }) => {
                const { worn } = slotStatus(itemId, spec, roster, demand);
                const share = topFor(slot, top?.specs[spec], items).find((x) => x.id === itemId)?.share;
                return (
                  <li key={slot} className="grid items-center gap-x-5 gap-y-0.5 py-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:py-2.5">
                    <ItemLink id={itemId} size={44}>
                      {t(`slot.${slot}`)}. <Sources item={items[itemId]} />{chosen && !main.has(itemId) ? <span className="block text-moonlight">{t("bis.differs", { list: pick(guide.lists[0].name) })}</span> : null}
                    </ItemLink>
                    {/* Under the piece on a phone, at the end of the row where there is room */}
                    <span className="flex flex-wrap gap-x-4 pl-14 text-[0.875rem] leading-snug text-haze sm:block sm:pl-0 sm:text-right">
                      {players.length ? (
                        <span className="flex items-center gap-2 sm:justify-end">
                          <span className="hidden -space-x-2 sm:flex">{worn.slice(0, FACES).map((id) => <Avatar key={id} raider={raiders.get(id)!} size={26} />)}</span>
                          {worn.length ? <span className="font-medium text-moonlight">{t("bis.have", { worn: worn.length, n: players.length })}</span> : t("bis.notWorn")}
                        </span>
                      ) : null}
                      {share ? <span className="block">{t("bis.share", { share: pct(share) })}</span> : null}
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : <p className="text-haze">{t("bis.noList")}</p>}
        </div>
        <section className="rounded-lg bg-panel p-5">
          <h2 className="text-sub">{t("bis.raiders")}</h2>
          {players.length ? (
            <ul className="rows mt-1">
              {players.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-3 py-2.5">
                  <RaiderLink raider={r} size={36} />
                  <BisCount worn={r.bisWorn} total={r.bisTotal} size={16} bare />
                </li>
              ))}
            </ul>
          ) : <p className="mt-2 text-haze">{t("bis.nobody")}</p>}
        </section>
      </div>
    </>
  );
}
