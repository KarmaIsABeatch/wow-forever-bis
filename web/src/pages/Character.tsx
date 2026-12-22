/** One raider: who they are, their gear slot by slot with the way to BiS, and every upgrade we know of. */
import { useData } from "../data";
import { useI18n } from "../i18n";
import { useMe } from "../me";
import { href, useRoute } from "../router";
import { useSite } from "../site";
import { Empty, fullName, IconUsers, LoadError, Loading, Portrait, Rich, TimeAgo, TitleBar, useSpecName, useTitle, Window, XpBar } from "../ui";
import { classColor } from "../../../shared/colors";
import type { CapStatus, CharacterData, RosterEntry } from "../../../shared/types";
import { Gear } from "./character/Gear";
import { Upgrades } from "./character/Upgrades";

export function Character() {
  const { t } = useI18n();
  const { parts } = useRoute();
  const { raiders } = useSite();
  const raider = raiders.get(Number(parts[1]));
  if (raider) return <Sheet key={raider.id} raider={raider} />;
  return (
    <Window page="character" title={t("char.unknown")} mark={<IconUsers />}>
      <Empty>
        <p>{t("char.unknownWhy")}</p>
        <a href={href("raiders")} className="button mt-4">{t("char.all")}</a>
      </Empty>
    </Window>
  );
}

function Sheet({ raider }: { raider: RosterEntry }) {
  const { t } = useI18n();
  const specName = useSpecName();
  const { data, error } = useData<CharacterData>(`characters/${raider.id}.json`);
  useTitle(fullName(raider));
  return (
    <div data-page="character" className="window">
      <TitleBar title={fullName(raider)} color={classColor(raider.classId)} mark={<Portrait raider={raider} />}>
        <p>{specName(raider.specKey, raider.classId)}{raider.ilvl ? `, ${t("me.level", { n: raider.ilvl })}` : ""}</p>
      </TitleBar>
      <div className="window-body">
        <Summary raider={raider} data={data} />
        {error ? <LoadError /> : !data ? <Loading /> : (
          <>
            <Gear character={data} />
            <Upgrades character={data} />
          </>
        )}
      </div>
    </div>
  );
}

function Summary({ raider, data }: { raider: RosterEntry; data: CharacterData | null }) {
  const { t, pick } = useI18n();
  const { bis } = useSite();
  const talents = data?.talentPoints.filter((p) => p.points > 0) ?? [];
  return (
    <div className="grid gap-x-12 gap-y-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="space-y-1">
        {talents.length ? <p>{t("char.talents", { list: talents.map((p) => `${pick(p.name)} ${p.points}`).join(", ") })}</p> : null}
        {data?.otherSpec ? (
          <p data-second-spec className="text-dim">
            <Rich text={t("char.secondSpec")} parts={{ spec: <a href={href("bis", data.otherSpec)} className="link tap">{pick(bis[data.otherSpec]?.name)}</a> }} />
          </p>
        ) : null}
        {data?.otherSpecGear ? <p data-other-spec className="max-w-prose text-warn">{t("char.otherSpecGear")}</p> : null}
        {raider.stale ? <p className="text-warn">{t("char.stale")} <TimeAgo iso={raider.updatedAt} /></p> : null}
        <ThisIsMe id={raider.id} />
      </div>
      <div className="space-y-3">
        <XpBar worn={raider.bisWorn} total={raider.bisTotal} marks={raider.bisTotal} />
        {data?.caps?.length ? <Caps caps={data.caps} /> : null}
      </div>
    </div>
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

/** Hit, expertise and defense against the point where more of them stops paying, as the game's skill bars. */
function Caps({ caps }: { caps: CapStatus[] }) {
  const { t, num, pct } = useI18n();
  return (
    <ul className="space-y-1.5">
      {caps.map((c) => {
        const show = c.group === "DEFENSE" ? num : (n: number) => pct(n);
        // Everyone starts at 300 defense: the bar shows the way from there
        const from = c.group === "DEFENSE" ? 300 : 0;
        const share = Math.max(0, Math.min(1, (c.value - from) / (c.cap - from)));
        return (
          <li key={c.group} className="bar">
            <span className={`fill ${share >= 1 ? "bg-done" : "bg-skill"}`} style={{ width: `${share * 100}%` }} aria-hidden />
            <span className="text flex min-h-7 items-center justify-between gap-3 px-2.5 text-[0.9375rem] leading-tight">
              <span className="font-medium">{t(`cap.${c.group}`)}</span>
              <span>{t(share >= 1 ? "cap.reached" : "cap.of", { value: show(c.value), cap: show(c.cap) })}</span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}
