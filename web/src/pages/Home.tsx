import { useI18n } from "../i18n";
import { ItemLink, PageTitle, RaiderLink } from "../ui";
import { useSite } from "../site";

export function Home() {
  const { t } = useI18n();
  const { roster } = useSite();
  return (
    <div data-page="home">
      <PageTitle title={t("home.title")} />
      {roster.slice(0, 3).map((r) => <p key={r.id}><RaiderLink raider={r} size={32} /></p>)}
      <ItemLink id={roster[0].next[0]} />
    </div>
  );
}
