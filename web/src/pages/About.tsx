import { useState } from "react";
import type { Meta, WeightsFile } from "../../../shared/types";
import { CLASSES } from "../../../shared/gamedata";
import { useData } from "../data";
import { useI18n } from "../i18n";
import { classColor, statLabel, TimeAgo } from "../components";

export function About() {
  const { t, pick, lang } = useI18n();
  const { data: meta } = useData<Meta>("meta.json");
  const { data: weights } = useData<WeightsFile>("weights.json");
  const specKeys = Object.keys(weights?.specs ?? {});
  const [spec, setSpec] = useState<string>("");
  const current = spec || specKeys[0];
  const w = current ? weights?.specs[current] : undefined;
  const fmt = (iso: string) => new Date(iso).toLocaleString(lang === "fr" ? "fr-FR" : "en-GB");

  return (
    <section className="space-y-6">
      <h1 className="font-display text-2xl font-bold text-gold">{t("about.title")}</h1>

      <div className="panel space-y-2 p-4 text-sm leading-relaxed">
        <h2 className="font-display text-lg font-semibold text-gold">{t("about.howTitle")}</h2>
        <p>{t("about.how1")}</p>
        <p>{t("about.how2")}</p>
        <p>{t("about.how3")}</p>
        <p>{t("about.how4")}</p>
      </div>

      <div className="panel p-4">
        <h2 className="font-display text-lg font-semibold text-gold">{t("about.weightsTitle")}</h2>
        {weights?.provisional ? (
          <p className="mt-1 rounded bg-amber-900/30 px-3 py-2 text-sm text-amber-200">{pick(weights.note)}</p>
        ) : null}
        <label className="mt-3 block text-sm">
          {t("about.weightsSpec")}{" "}
          <select value={current} onChange={(e) => setSpec(e.target.value)} className="ml-2 rounded border border-line bg-panel px-2 py-1">
            {specKeys.map((k) => {
              const s = weights!.specs[k];
              return (
                <option key={k} value={k}>
                  {pick(s.name)} ({CLASSES[s.classId]?.slug})
                </option>
              );
            })}
          </select>
        </label>
        {w ? (
          <table className="mt-3 w-full max-w-md text-sm">
            <tbody>
              {Object.entries(w.weights)
                .sort((a, b) => b[1] - a[1])
                .map(([k, v]) => (
                  <tr key={k} className="border-b border-line/40">
                    <td className="py-1" style={{ color: classColor(w.classId) }}>{statLabel(t, k)}</td>
                    <td className="py-1 text-right tabular-nums">{v}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        ) : null}
      </div>

      {meta ? (
        <div className="panel p-4 text-sm">
          <h2 className="font-display text-lg font-semibold text-gold">{t("about.freshTitle")}</h2>
          <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-6 gap-y-1">
            <dt className="text-muted">{t("about.generated")}</dt>
            <dd>{fmt(meta.generatedAt)} (<TimeAgo iso={meta.generatedAt} />)</dd>
            <dt className="text-muted">{t("about.lastSuccess")}</dt>
            <dd>{fmt(meta.lastSuccessAt)}</dd>
            <dt className="text-muted">{t("about.raiders")}</dt>
            <dd>{meta.raiderCount}</dd>
            <dt className="text-muted">{t("about.staleCount")}</dt>
            <dd>{meta.staleCount}</dd>
            <dt className="text-muted">{t("about.catalog")}</dt>
            <dd>{meta.catalogSize}</dd>
          </dl>
          {meta.unweightedStats.length ? (
            <p className="mt-3 text-xs text-muted">
              {t("about.unweighted")}: {meta.unweightedStats.join(", ")}
            </p>
          ) : null}
          {meta.errors.length ? (
            <div className="mt-3">
              <p className="text-xs text-muted">{t("about.errors")}:</p>
              <ul className="list-disc pl-5 text-xs text-red-300">
                {meta.errors.map((e) => <li key={e}>{e}</li>)}
              </ul>
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="panel space-y-2 p-4 text-sm">
        <h2 className="font-display text-lg font-semibold text-gold">{t("about.addonTitle")}</h2>
        <p>{t("about.addonWhy")}</p>
        <a href="MinuitBisExport.zip" className="inline-block rounded border border-gold-dim px-3 py-1.5 font-semibold text-gold hover:bg-gold/10">
          ⬇ {t("about.addonDownload")}
        </a>
        <ol className="list-decimal space-y-1 pl-5">
          <li>{t("about.addonStep1")}</li>
          <li>{t("about.addonStep2")}</li>
          <li>{t("about.addonStep3")}</li>
          <li>{t("about.addonStep4")}</li>
        </ol>
        {meta?.addonExport ? (
          <p className="text-xs text-muted">
            {t("about.addonLast", { n: meta.addonExport.items })}
            {meta.addonExport.at ? <> · <TimeAgo iso={meta.addonExport.at} /></> : null}
            {meta.addonExport.lootSource ? (
              <> · {t(meta.addonExport.lootSource === "export" ? "about.lootFromExport" : "about.lootFromImporter")}</>
            ) : null}
          </p>
        ) : null}
      </div>

      <div className="panel space-y-2 p-4 text-sm">
        <h2 className="font-display text-lg font-semibold text-gold">{t("about.creditsTitle")}</h2>
        <p>{t("about.credits")}</p>
        <p className="text-muted">{t("about.disclaimer")}</p>
      </div>
    </section>
  );
}
