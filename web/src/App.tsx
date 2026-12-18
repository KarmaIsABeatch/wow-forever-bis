import { useEffect } from "react";
import { useI18n, type Lang } from "./i18n";
import { href, useRoute } from "./router";
import { useData } from "./data";
import type { Meta, Summary } from "../../shared/types";
import { ext, LoadError, Loading, Moon, TimeAgo } from "./components";
import { Overview } from "./pages/Overview";
import { Parses } from "./pages/Parses";
import { Consumables } from "./pages/Consumables";
import { Night, Nights } from "./pages/Nights";
import { Raider } from "./pages/Raider";

const REPO = "https://github.com/KarmaIsABeatch/wow-forever-bis";
const PAGES = ["", "parses", "consumables", "nights", "raider"];

export function App() {
  const { t, lang, setLang } = useI18n();
  const route = useRoute();
  const { data: meta } = useData<Meta>("meta.json");
  const { data: summary, error } = useData<Summary>("summary.json");
  const page = PAGES.includes(route[0] ?? "") ? route[0] ?? "" : "";
  useEffect(() => {
    document.title = t("site.title");
  }, [t, lang]);

  const nav = [
    { key: "", label: t("nav.overview") },
    { key: "parses", label: t("nav.parses") },
    { key: "consumables", label: t("nav.consumables") },
    { key: "nights", label: t("nav.nights"), short: t("nav.nightsShort") },
  ];
  const active = page === "raider" ? "" : page;

  return (
    <div className="mx-auto flex min-h-screen max-w-6xl flex-col px-4 sm:px-8">
      <header className="flex flex-wrap items-center gap-x-10 gap-y-2 pt-6 pb-4">
        <a href={href()} className="group flex items-center gap-3 rounded-sm">
          <Moon value={28} size={34} className="-rotate-12" />
          <span>
            <span className="block font-display text-[1.75rem] leading-none tracking-[0.04em] text-moonlight group-hover:text-moon">
              {meta?.guild.name ?? "Minuit"}
            </span>
            <span className="mt-1 hidden text-[13px] leading-tight text-haze sm:block">{t("site.subtitle")}</span>
          </span>
        </a>
        <nav aria-label={t("nav.main")} className="scroll-x order-3 -mx-1 flex w-full gap-5 sm:order-none sm:mx-0 sm:w-auto sm:gap-6">
          {nav.map((n) => (
            <a
              key={n.key}
              href={href(n.key)}
              aria-current={active === n.key ? "page" : undefined}
              className={`shrink-0 border-b-2 px-1 pb-1 text-[17px] transition-colors ${
                active === n.key ? "border-moonwell text-moonlight" : "border-transparent text-haze hover:text-moonlight"
              }`}
            >
              {n.short ? (
                <>
                  <span className="sm:hidden">{n.short}</span>
                  <span className="hidden sm:inline">{n.label}</span>
                </>
              ) : (
                n.label
              )}
            </a>
          ))}
        </nav>
        <div role="group" aria-label={t("lang.label")} className="ml-auto flex text-[13px]">
          {(["fr", "en"] as Lang[]).map((l) => (
            <button
              key={l}
              onClick={() => setLang(l)}
              aria-pressed={lang === l}
              className={`px-2 py-1 font-medium ${lang === l ? "text-moonwell" : "text-haze hover:text-moonlight"}`}
            >
              {l.toUpperCase()}
            </button>
          ))}
        </div>
      </header>

      <main className="flex-1 border-t border-rule pt-8 pb-16">
        {error ? (
          <LoadError />
        ) : !summary ? (
          <Loading />
        ) : page === "parses" ? (
          <Parses summary={summary} />
        ) : page === "consumables" ? (
          <Consumables summary={summary} />
        ) : page === "nights" && route[1] ? (
          <Night key={route[1]} code={route[1]} summary={summary} />
        ) : page === "nights" ? (
          <Nights summary={summary} />
        ) : page === "raider" && route[1] ? (
          <Raider key={route[1]} id={route[1]} summary={summary} />
        ) : (
          <Overview summary={summary} />
        )}
      </main>

      <footer className="border-t border-rule py-6 text-[13px] leading-relaxed text-haze">
        <p className="max-w-3xl">
          {t("footer.data")}{" "}
          <a className="underline decoration-rule underline-offset-2 hover:text-moonlight" href={meta?.guild.url ?? "https://forever.warcraftlogs.com"} {...ext}>Warcraft Logs</a>
          {meta ? <> · {t("footer.updated")} <TimeAgo iso={meta.generatedAt} /></> : null}
          {meta?.since ? <> · {t("footer.since", { date: new Date(`${meta.since}T12:00:00Z`).toLocaleDateString(lang === "fr" ? "fr-FR" : "en-GB", { day: "numeric", month: "long" }) })}</> : null}
          {" · "}
          <a className="underline decoration-rule underline-offset-2 hover:text-moonlight" href={REPO} {...ext}>{t("footer.source")}</a>
        </p>
        <p className="mt-2 max-w-3xl">{t("footer.privacy")} {t("footer.disclaimer")}</p>
      </footer>
    </div>
  );
}
