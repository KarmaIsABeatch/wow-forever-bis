/** One raider: who they are, their gear slot by slot with the way to BiS, and every upgrade we know of. */
import { useData } from "../data";
import { useI18n } from "../i18n";
import { useMe } from "../me";
import { href, useRoute } from "../router";
import { useSite } from "../site";
import { BisBar, Careful, Empty, fullName, LoadError, Loading, PageHead, TimeAgo, useSpecName, Window } from "../ui";
import { classColor } from "../../../shared/colors";
import type { CharacterData, RosterEntry } from "../../../shared/types";
import { Gear } from "./character/Gear";
import { Targets } from "./character/Targets";
import { Upgrades } from "./character/Upgrades";

export function Character() {
  const { t } = useI18n();
  const { parts } = useRoute();
  const { raiders } = useSite();
  const raider = raiders.get(Number(parts[1]));
  if (raider) return <Sheet key={raider.id} raider={raider} />;
  return (
    <Window page="character" title={t("char.unknown")}>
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
  return (
    <div data-page="character">
      <PageHead
        title={fullName(raider)}
        color={classColor(raider.classId)}
        intro={
          <p className="text-[1.0625rem] leading-snug text-ink">
            {specName(raider.specKey, raider.classId)}
            {raider.ilvl ? <span className="block text-dim first-letter:uppercase">{t("me.level", { n: raider.ilvl })}</span> : null}
          </p>
        }
      >
        <BisBar worn={raider.bisWorn} total={raider.bisTotal} />
        <ThisIsMe id={raider.id} />
      </PageHead>
      {raider.stale || data?.otherSpecGear ? (
        <div className="mb-4 space-y-1 px-3 sm:px-6 lg:px-0">
          {raider.stale ? <Careful>{t("char.stale")} <TimeAgo iso={raider.updatedAt} /></Careful> : null}
          {data?.otherSpecGear ? <div data-other-spec><Careful>{t("char.otherSpecGear")}</Careful></div> : null}
        </div>
      ) : null}
      {error ? <div className="window"><LoadError /></div> : !data ? <div className="window"><Loading /></div> : (
        <>
          <Gear character={data} />
          <div className="mt-10 grid items-start gap-x-8 gap-y-10 px-3 sm:px-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.9fr)] lg:px-0">
            <Targets character={data} />
            <Upgrades character={data} />
          </div>
        </>
      )}
    </div>
  );
}

function ThisIsMe({ id }: { id: number }) {
  const { t } = useI18n();
  const [me, setMe] = useMe();
  const mine = me === id;
  return (
    <button type="button" aria-pressed={mine} className={`button mt-4 ${mine ? "button-quiet" : ""}`} onClick={() => setMe(mine ? null : id)}>
      {t(mine ? "char.mine" : "char.isMe")}
    </button>
  );
}
