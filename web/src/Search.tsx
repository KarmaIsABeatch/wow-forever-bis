/** Search over raiders, items, bosses and specs, from any page ("/" on a keyboard). */
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { useI18n } from "./i18n";
import { go, href } from "./router";
import { useSiteState, type Site } from "./site";
import { Avatar, fullName, IconChest, IconClose, IconSearch, ItemIcon, Moon, useItemKind, useSpecName } from "./ui";
import { classColor, qualityColor } from "../../shared/colors";
import { CLASSES } from "../../shared/gamedata";
import { search, type SearchEntry } from "../../shared/search";

function entriesOf(site: Site): SearchEntry[] {
  return [
    ...site.roster.map((r) => ({ kind: "raider" as const, id: String(r.id), names: [fullName(r)] })),
    ...site.loot.flatMap((r) => r.bosses.map((b) => ({ kind: "boss" as const, id: `${r.id}/${b.id}`, names: [b.name.en, b.name.fr] }))),
    ...Object.entries(site.bis).map(([key, s]) => {
      const cls = CLASSES[s.classId]?.name;
      return { kind: "spec" as const, id: key, names: [`${s.name.en} ${cls?.en}`, `${cls?.fr} ${s.name.fr}`] };
    }),
    ...Object.values(site.items).map((i) => ({ kind: "item" as const, id: String(i.id), names: [i.name.en, i.name.fr] })),
  ];
}

const addressOf = (e: SearchEntry) =>
  e.kind === "raider" ? href("character", e.id) : e.kind === "boss" ? href("loot", ...e.id.split("/")) : e.kind === "spec" ? href("bis", e.id) : href("item", e.id);

export function SearchDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useI18n();
  const site = useSiteState();
  const dialog = useRef<HTMLDialogElement>(null);
  const list = useId();
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const entries = useMemo(() => (typeof site === "string" ? [] : entriesOf(site)), [site]);
  const found = useMemo(() => search(entries, q, 10), [entries, q]);

  useEffect(() => {
    const d = dialog.current;
    if (!d || !open) return;
    setQ("");
    setActive(0);
    d.showModal();
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.documentElement.style.overflow = "";
      d.close();
    };
  }, [open]);
  useEffect(() => {
    document.getElementById(`${list}-${active}`)?.scrollIntoView({ block: "nearest" });
  }, [active, list]);

  const choose = (e: SearchEntry | undefined) => {
    if (!e) return;
    onClose();
    go(addressOf(e));
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (found.length) setActive((active + (e.key === "ArrowDown" ? 1 : found.length - 1)) % found.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      choose(found[active]);
    }
  };

  return (
    <dialog
      ref={dialog}
      aria-label={t("search.title")}
      onClose={onClose}
      onClick={(e) => e.target === dialog.current && onClose()}
      className="mx-auto mt-0 max-h-[85dvh] w-full max-w-xl overflow-hidden rounded-b-xl bg-panel p-0 text-moonlight shadow-2xl backdrop:bg-night/80 sm:mt-[10vh] sm:rounded-xl"
    >
      <div className="flex max-h-[85dvh] flex-col">
        <div className="flex items-center gap-3 border-b border-rule pl-4 pr-2">
          <IconSearch className="text-haze" />
          <input
            autoFocus
            type="text"
            role="combobox"
            aria-expanded={found.length > 0}
            aria-controls={list}
            aria-activedescendant={found.length ? `${list}-${active}` : undefined}
            aria-label={t("search.title")}
            autoComplete="off"
            enterKeyHint="go"
            placeholder={t("search.placeholder")}
            className="h-14 min-w-0 flex-1 bg-transparent text-[1.0625rem] outline-none placeholder:text-haze"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setActive(0);
            }}
            onKeyDown={onKeyDown}
          />
          <button type="button" aria-label={t("search.close")} className="flex h-11 w-11 items-center justify-center rounded-lg text-haze hover:text-moonlight" onClick={onClose}>
            <IconClose />
          </button>
        </div>
        {typeof site !== "string" && found.length ? (
          <ul id={list} role="listbox" aria-label={t("search.results")} className="overflow-y-auto p-2">
            {found.map((e, i) => (
              <li
                key={`${e.kind}-${e.id}`}
                id={`${list}-${i}`}
                role="option"
                aria-selected={i === active}
                className="flex min-h-12 items-center gap-3 rounded-lg px-2 py-1.5 aria-selected:bg-panel-2"
                onPointerMove={() => setActive(i)}
                onClick={() => choose(e)}
              >
                <Result entry={e} site={site} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="p-4 text-haze" role="status">{q.trim() ? t("search.none", { q: q.trim() }) : t("search.hint")}</p>
        )}
      </div>
    </dialog>
  );
}

function Result({ entry, site }: { entry: SearchEntry; site: Site }) {
  const { t, pick } = useI18n();
  const kindOf = useItemKind();
  const specName = useSpecName();
  if (entry.kind === "raider") {
    const r = site.raiders.get(Number(entry.id))!;
    return <Row mark={<Avatar raider={r} size={32} />} name={fullName(r)} color={classColor(r.classId)} sub={specName(r.specKey, r.classId)} />;
  }
  if (entry.kind === "item") {
    const item = site.items[entry.id];
    return <Row mark={<ItemIcon item={item} size={32} />} name={pick(item.name)} color={qualityColor(item.quality)} sub={kindOf(item)} />;
  }
  if (entry.kind === "boss") {
    const [raid, boss] = entry.id.split("/");
    const r = site.loot.find((x) => x.id === raid);
    return <Row mark={<Glyph><IconChest /></Glyph>} name={pick(r?.bosses.find((b) => b.id === boss)?.name)} sub={pick(r?.name)} />;
  }
  const spec = site.bis[entry.id];
  return <Row mark={<Glyph><Moon value={100} size={18} /></Glyph>} name={specName(entry.id, spec.classId)} color={classColor(spec.classId)} sub={t("search.bisList")} />;
}

const Glyph = ({ children }: { children: ReactNode }) => <span className="flex w-8 shrink-0 justify-center text-haze">{children}</span>;

function Row({ mark, name, color, sub }: { mark: ReactNode; name: string; color?: string; sub: string }) {
  return (
    <>
      {mark}
      <span className="min-w-0 leading-snug">
        <span className="block font-medium" style={{ color }}>{name}</span>
        <span className="block text-[0.875rem] text-haze">{sub}</span>
      </span>
    </>
  );
}
