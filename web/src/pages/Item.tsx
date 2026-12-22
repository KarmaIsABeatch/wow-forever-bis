/** One item: what it is, where it comes from, who should get it, who wears it already. */
import { useMemo, useState, type ReactNode } from "react";
import { useData } from "../data";
import { useI18n } from "../i18n";
import { useMe } from "../me";
import { href } from "../router";
import { useSite } from "../site";
import { BisMark, Empty, ItemCard, ItemIcon, ItemLink, ItemMini, PageTitle, RaiderLink, Rich, Sources, Stale, useItemKind, useSpecName, useTitle, Worth } from "../ui";
import { classColor, qualityColor } from "../../../shared/colors";
import { rankedByLevel, statsMissing } from "../../../shared/demand";
import { CLASSES } from "../../../shared/gamedata";
import { listedBy, topShares } from "../../../shared/lists";
import type { Candidate, Item, TopGearFile } from "../../../shared/types";

const FIRST = 10;

export function ItemPage({ id }: { id: number }) {
  const { t } = useI18n();
  const { items } = useSite();
  const item = items[id];
  return (
    <div data-page="item" className="page pt-6 lg:pt-10">
      {item ? <Sheet key={id} item={item} /> : (
        <>
          <PageTitle title={t("item.notFound")} />
          <Empty>
            <p>{t("item.notFoundWhy")}</p>
            <a href={href("loot")} className="button mt-4">{t("home.allBosses")}</a>
          </Empty>
        </>
      )}
    </div>
  );
}

function Sheet({ item }: { item: Item }) {
  const { t, pick } = useI18n();
  const { loot, demand, items } = useSite();
  const kind = useItemKind();
  useTitle(pick(item.name));
  const drops = useMemo(() => loot.flatMap((r) => r.bosses.flatMap((b) => b.items)), [loot]);
  const tokenFor = drops.find((e) => e.itemId === item.id)?.tokenFor;
  const tokens = [...new Set(drops.filter((e) => Object.values(e.tokenFor ?? {}).some((ids) => ids.includes(item.id))).map((e) => e.itemId))];
  const { want = [], worn = [] } = demand[item.id] ?? {};
  return (
    <>
      <header className="mb-8 flex items-center gap-4">
        <ItemIcon item={item} size={64} />
        <div className="min-w-0">
          <h1 className="text-title" style={{ color: qualityColor(item.quality) }}>{pick(item.name)}</h1>
          <p className="mt-1 text-haze">{kind(item)}</p>
        </div>
      </header>
      {/* On a phone: the item, who should get it, then the rest. From 1024 px the first and last share the left column */}
      <div className="grid gap-x-14 gap-y-10 lg:grid-cols-[18rem_minmax(0,1fr)] lg:grid-rows-[auto_1fr]">
        <div className="space-y-6">
          <div className="tooltip px-4 py-3.5 text-[0.9375rem]"><ItemCard item={item} bare /></div>
          <Part title={t("item.where")}>
            <p><Sources item={item} /></p>
            {tokens.map((id) => <p key={id} className="mt-2 text-haze"><TokenNote id={id} /></p>)}
          </Part>
        </div>
        <div className="space-y-12 lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <Ranking item={item} want={want} unknown={statsMissing({ itemId: item.id, tokenFor }, items)} />
          {worn.length ? <WornBy ids={worn} /> : null}
        </div>
        <div className="space-y-8 lg:col-start-1 lg:row-start-2">
          {tokenFor ? <Pieces tokenFor={tokenFor} /> : null}
          <Elsewhere item={item} />
        </div>
      </div>
    </>
  );
}

function Part({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="text-sub">{title}</h2>
      {note ? <p className="text-[0.875rem] text-haze">{note}</p> : null}
      <div className="mt-1.5">{children}</div>
    </section>
  );
}

function TokenNote({ id }: { id: number }) {
  const { t, pick } = useI18n();
  const { items } = useSite();
  return <Rich text={t("item.token")} parts={{ token: <a href={href("item", id)} className="link" style={{ color: qualityColor(items[id]?.quality) }}>{pick(items[id]?.name)}</a> }} />;
}

// ---- Who should get it ----------------------------------------------------------------

/** `unknown`: some of its stats aren't known, so an empty list doesn't mean that nobody needs it. */
function Ranking({ item, want, unknown }: { item: Item; want: Candidate[]; unknown: boolean }) {
  const { t } = useI18n();
  const { raiders, items } = useSite();
  const [me] = useMe();
  const [all, setAll] = useState(false);
  const mine = want.findIndex((w) => w.c === me);
  const shown = want.map((w, i) => ({ w, place: i + 1 })).filter((x) => all || x.place <= FIRST || x.place === mine + 1);
  return (
    <section>
      <h2 className="text-heading">{t("item.who")}</h2>
      {want.length ? (
        <>
          <p className="mt-1 max-w-prose text-haze">{t("item.whoNote")}{rankedByLevel(item.id, want, items) ? ` ${t("worth.how")}` : ""}</p>
          <ol className="rows mt-3">
            {shown.map(({ w, place }) => (raiders.has(w.c) ? <Row key={w.c} itemId={item.id} want={w} place={place} mine={w.c === me} /> : null))}
          </ol>
          {all || want.length <= shown.length ? null : (
            <button type="button" className="button button-quiet mt-4" onClick={() => setAll(true)}>{t("list.all", { n: want.length })}</button>
          )}
        </>
      ) : <p data-no-stats={unknown || undefined} className="mt-2 max-w-prose text-haze">{t(unknown ? "item.noStats" : "item.nobody")}</p>}
    </section>
  );
}

function Row({ itemId, want, place, mine }: { itemId: number; want: Candidate; place: number; mine: boolean }) {
  const { t, pick } = useI18n();
  const { raiders, items } = useSite();
  const specName = useSpecName();
  const r = raiders.get(want.c)!;
  return (
    <li className={`-mx-2 grid grid-cols-[1.5rem_minmax(0,1fr)_auto] items-center gap-x-3 rounded px-2 py-2.5 xl:grid-cols-[1.5rem_minmax(0,1fr)_auto_8.5rem] ${mine ? "bg-panel" : ""}`}>
      <span className="text-right text-haze">{place}</span>
      <RaiderLink raider={r} size={42}>
        {specName(r.specKey, r.classId)}
        {want.piece ? <span className="block">{t("item.takes", { item: pick(items[want.piece]?.name) })}</span> : null}
        {r.recent ? <span className="block">{t("item.recent", { n: r.recent })}</span> : null}
        <Stale raider={r} />
      </RaiderLink>
      <span className="hidden items-center gap-2 text-[0.9375rem] text-haze xl:flex">
        {want.replaces.length ? <>{t("up.replaces")} {want.replaces.map((id) => <ItemMini key={id} id={id} size={32} />)}</> : null}
      </span>
      <span className="flex flex-col items-end gap-x-4 gap-y-0.5 sm:flex-row sm:justify-end">
        {want.bis ? <BisMark /> : null}
        <Worth want={want} itemId={itemId} />
      </span>
    </li>
  );
}

/** A token's pieces, class by class. */
function Pieces({ tokenFor }: { tokenFor: Record<string, number[]> }) {
  const { t, pick } = useI18n();
  const { items } = useSite();
  const kind = useItemKind();
  return (
    <section data-pieces>
      <h2 className="text-sub">{t("item.pieces")}</h2>
      <div className="mt-2 grid gap-x-10 gap-y-4 sm:grid-cols-2 lg:grid-cols-1">
        {Object.entries(tokenFor).map(([cls, ids]) => (
          <div key={cls}>
            <h3 className="font-sans text-[1rem] font-medium" style={{ color: classColor(Number(cls)) }}>{pick(CLASSES[Number(cls)]?.name)}</h3>
            <ul>{ids.map((id) => <li key={id} className="py-1.5"><ItemLink id={id} size={36}>{items[id] ? kind(items[id]) : null}</ItemLink></li>)}</ul>
          </div>
        ))}
      </div>
    </section>
  );
}

function WornBy({ ids }: { ids: number[] }) {
  const { t } = useI18n();
  const { raiders } = useSite();
  return (
    <section>
      <h2 className="text-heading">{t("item.wornBy")}</h2>
      <ul className="mt-3 flex flex-wrap gap-x-8 gap-y-1">
        {ids.map((id) => raiders.get(id)).map((r) => (r ? <li key={r.id} className="py-1.5"><RaiderLink raider={r} size={32} /></li> : null))}
      </ul>
    </section>
  );
}

// ---- Beyond the guild --------------------------------------------------------------------

/** The guides that list it and the top players who wear it. */
function Elsewhere({ item }: { item: Item }) {
  const { t, pick, pct } = useI18n();
  const { bis } = useSite();
  const { data: top } = useData<TopGearFile>("top-gear.json");
  const specName = useSpecName();
  const lists = listedBy(item.id, bis);
  const shares = top ? topShares(item.id, top).slice(0, 8) : [];
  const spec = (key: string, list?: string) => {
    const name = specName(key, bis[key].classId);
    return <a href={href("bis", key)} className="flex min-h-11 items-center font-medium underline-offset-4 hover:underline lg:min-h-8" style={{ color: classColor(bis[key].classId) }}>{list ? t("item.otherList", { spec: name, list }) : name}</a>;
  };
  return (
    <>
      {lists.length ? (
        <Part title={t("item.lists")}>
          <ul>{lists.map((l) => <li key={l.spec}>{spec(l.spec, l.list && pick(l.list))}</li>)}</ul>
        </Part>
      ) : null}
      {shares.length ? (
        <Part title={t("item.top")} note={t("item.topNote")}>
          <ul>{shares.filter((s) => bis[s.spec]).map((s) => <li key={s.spec} className="flex items-center justify-between gap-4">{spec(s.spec)}<span>{pct(s.share)}</span></li>)}</ul>
        </Part>
      ) : null}
    </>
  );
}
