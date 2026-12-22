/** One raider: who they are, their gear slot by slot with the way to BiS, and every upgrade we know of. */
import { useData } from "../data";
import { useI18n } from "../i18n";
import { useMe } from "../me";
import { href, useRoute } from "../router";
import { useSite } from "../site";
import { Avatar, Empty, fullName, LoadError, Loading, Moon, PageTitle, Rich, TimeAgo, useSpecName, useTitle } from "../ui";
import { classColor } from "../../../shared/colors";
import type { CapStatus, CharacterData, RosterEntry } from "../../../shared/types";
import { Gear } from "./character/Gear";
import { Upgrades } from "./character/Upgrades";

export function Character() {
  const { t } = useI18n();
  const { parts } = useRoute();
  const { raiders } = useSite();
  const raider = raiders.get(Number(parts[1]));
  return (
    <div data-page="character" className="page pt-6 lg:pt-10">
      {raider ? <Sheet key={raider.id} raider={raider} /> : (
        <>
          <PageTitle title={t("char.unknown")} />
          <Empty>
            <p>{t("char.unknownWhy")}</p>
            <a href={href("raiders")} className="button mt-4">{t("char.all")}</a>
          </Empty>
        </>
      )}
    </div>
  );
}

function Sheet({ raider }: { raider: RosterEntry }) {
  const { data, error } = useData<CharacterData>(`characters/${raider.id}.json`);
  useTitle(fullName(raider));
  return (
    <>
      <Header raider={raider} data={data} />
      {error ? <LoadError /> : !data ? <Loading /> : (
        <>
          <Gear character={data} />
          <Upgrades character={data} />
        </>
      )}
    </>
  );
}

function Header({ raider, data }: { raider: RosterEntry; data: CharacterData | null }) {
  const { t, pick } = useI18n();
  const { bis } = useSite();
  const specName = useSpecName();
  const talents = data?.talentPoints.filter((p) => p.points > 0) ?? [];
  return (
    <header className="flex flex-col gap-x-12 gap-y-6 lg:flex-row lg:items-start lg:justify-between">
      <div className="flex items-start gap-4 sm:gap-5">
        <Avatar raider={raider} size={76} />
        <div className="min-w-0">
          <h1 className="text-title" style={{ color: classColor(raider.classId) }}>{fullName(raider)}</h1>
          <p className="mt-1">{specName(raider.specKey, raider.classId)}{raider.ilvl ? `, ${t("me.level", { n: raider.ilvl })}` : ""}</p>
          {talents.length ? <p className="text-[0.9375rem] text-haze">{t("char.talents", { list: talents.map((p) => `${pick(p.name)} ${p.points}`).join(", ") })}</p> : null}
          {data?.otherSpec ? (
            <p data-second-spec className="text-[0.9375rem] text-haze">
              <Rich text={t("char.secondSpec")} parts={{ spec: <a href={href("bis", data.otherSpec)} className="link tap">{pick(bis[data.otherSpec]?.name)}</a> }} />
            </p>
          ) : null}
          {data?.otherSpecGear ? <p data-other-spec className="mt-1 max-w-prose text-[0.9375rem] text-warn">{t("char.otherSpecGear")}</p> : null}
          {raider.stale ? <p className="mt-1 text-[0.9375rem] text-warn">{t("char.stale")} <TimeAgo iso={raider.updatedAt} /></p> : null}
          <ThisIsMe id={raider.id} />
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-10 gap-y-5">
        <div className="flex items-center gap-4">
          <Moon value={raider.bisTotal ? (raider.bisWorn / raider.bisTotal) * 100 : 0} size={72} />
          <p className="max-w-36 leading-snug">
            <span className="block font-display text-[1.75rem] font-semibold leading-none text-moon">{raider.bisWorn}<span className="text-haze"> / {raider.bisTotal}</span></span>
            <span className="text-[0.9375rem] text-haze">{t("char.bisWorn")}</span>
          </p>
        </div>
        {data?.caps?.length ? <Caps caps={data.caps} /> : null}
      </div>
    </header>
  );
}

function ThisIsMe({ id }: { id: number }) {
  const { t } = useI18n();
  const [me, setMe] = useMe();
  const mine = me === id;
  return (
    <button type="button" aria-pressed={mine} className={`button mt-3 ${mine ? "button-quiet" : ""}`} onClick={() => setMe(mine ? null : id)}>
      {t(mine ? "char.mine" : "char.isMe")}
    </button>
  );
}

/** Hit, expertise and defense against the point where more of them stops paying. */
function Caps({ caps }: { caps: CapStatus[] }) {
  const { t, num, pct } = useI18n();
  return (
    <dl className="grid w-full gap-2 sm:w-60">
      {caps.map((c) => {
        const show = c.group === "DEFENSE" ? num : (n: number) => pct(n);
        // Everyone starts at 300 defense: the bar shows the way from there
        const from = c.group === "DEFENSE" ? 300 : 0;
        const share = Math.max(0, Math.min(1, (c.value - from) / (c.cap - from)));
        return (
          <div key={c.group}>
            <div className="flex items-baseline justify-between gap-3 text-[0.9375rem]">
              <dt>{t(`cap.${c.group}`)}</dt>
              <dd className={share >= 1 ? "text-gain" : "text-haze"}>{t(share >= 1 ? "cap.reached" : "cap.of", { value: show(c.value), cap: show(c.cap) })}</dd>
            </div>
            <div className="mt-1 h-1.5 rounded-full bg-panel-2" aria-hidden>
              <div className={`h-full rounded-full ${share >= 1 ? "bg-gain" : "bg-haze"}`} style={{ width: `${share * 100}%` }} />
            </div>
          </div>
        );
      })}
    </dl>
  );
}
