import { useI18n } from "./i18n";

export function App() {
  const { t } = useI18n();
  return <main data-page="home">{t("site.name")}</main>;
}
