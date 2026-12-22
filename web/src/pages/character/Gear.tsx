/**
 * The gear as in the game: the raider between two columns of slots. Choosing a slot shows what is worn, the BiS
 * piece and where it drops, other upgrades, and what top players wear there: in the raider's place, or under the
 * slot on a phone.
 */
import { useMemo, useState, type ReactNode } from "react";
import { useData } from "../../data";
import { useI18n } from "../../i18n";
import { href, setQuery, useRoute } from "../../router";
import { findBoss, useSite } from "../../site";
import { BisMark, fullName, Gain, IconClose, ItemIcon, ItemLink, ItemMini, Sources, Star, useDate, useMedia, useStatName } from "../../ui";
import { qualityColor } from "../../../../shared/colors";
import { othersFor, statDiff, topFor } from "../../../../shared/compare";
import { needsOneHander, targetsFor } from "../../../../shared/demand";
import { groupOfSlot } from "../../../../shared/gamedata";
import type { CharacterData, EquipSlot, Item, TopGearFile } from "../../../../shared/types";

const LEFT: EquipSlot[] = ["head", "neck", "shoulder", "back", "chest", "wrist", "main_hand", "off_hand", "ranged"];
const RIGHT: EquipSlot[] = ["hands", "waist", "legs", "feet", "finger_1", "finger_2", "trinket_1", "trinket_2"];

export function Gear({ character }: { character: CharacterData }) {
  const { t } = useI18n();
  const { query } = useRoute();
  const beside = useMedia("(width >= 64rem)");
  const slot = [...LEFT, ...RIGHT].find((s) => s === query.get("slot")) ?? null;
  const choose = (s: EquipSlot | null) => setQuery({ slot: s });
  const column = (slots: EquipSlot[], mirrored = false) => (
    <ul className="rows">
      {slots.map((s) => (
        <li key={s}>
          <SlotRow character={character} slot={s} open={s === slot} onOpen={() => choose(s === slot ? null : s)} mirrored={mirrored} />
          {s === slot && !beside ? <div className="well -mx-2 mb-3 p-4 pt-3"><SlotDetail character={character} slot={s} /></div> : null}
        </li>
      ))}
    </ul>
  );
  return (
    <section className="mt-10">
      <h2 className="text-heading">{t("gear.title")}</h2>
      <p className="mt-1 max-w-[85ch] text-dim">{t("gear.how")}</p>
      <div className="mt-4 grid items-start gap-x-6 lg:grid-cols-[minmax(0,1fr)_20rem] xl:grid-cols-[minmax(0,1fr)_20rem_minmax(0,1fr)]">
        {column(LEFT)}
        <div className="xl:col-start-3 xl:row-start-1">{column(RIGHT, true)}</div>
        <div className="max-lg:mt-8 lg:sticky lg:top-6 lg:col-start-2 lg:row-span-2 lg:row-start-1 xl:row-span-1">
          {beside && slot ? (
            <div className="well max-h-[calc(100dvh-3rem)] overflow-y-auto p-5">
              <button type="button" aria-label={t("gear.close")} className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded text-dim hover:text-ink" onClick={() => choose(null)}>
                <IconClose />
              </button>
              <SlotDetail character={character} slot={slot} />
            </div>
          ) : (
            <div className="space-y-6">
              {/* A large picture, and a long way down to the slots: not on a phone */}
              {beside ? <Stage character={character} /> : null}
              <Targets character={character} />
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

/** The raider as they stand in the game, in front of Mount Hyjal. */
function Stage({ character }: { character: CharacterData }) {
  const { t } = useI18n();
  const [broken, setBroken] = useState(false);
  if (!character.picture || broken) return null;
  return (
    <div data-stage className="stage well">
      <img src={character.picture} alt={t("gear.picture", { name: fullName(character) })} decoding="async" onError={() => setBroken(true)} />
    </div>
  );
}

const slotKey = (slot: EquipSlot) => `slot.${slot}`;

/** What is wrong with a slot, or right: the BiS mark, or what the BiS piece would bring. */
function useSlot(character: CharacterData, slot: EquipSlot) {
  const { items } = useSite();
  const worn = character.gear.find((g) => g.slot === slot);
  const bis = character.bis.find((b) => b.slot === slot && b.itemId !== null);
  // A ring or trinket can sit in the other slot: the slot is done when what it holds is a BiS piece
  const group = groupOfSlot(slot);
  const done = !!worn && character.bis.some((b) => b.itemId === worn.itemId && groupOfSlot(b.slot) === group);
  const missing = character.bis.filter((b) => b.itemId !== null && !b.worn && groupOfSlot(b.slot) === group);
  const target = done ? undefined : (missing.find((b) => b.slot === slot) ?? missing[0]);
  return {
    worn, bis, done, target,
    item: worn && items[worn.itemId],
    wish: target && character.wishlist.find((w) => w.itemId === target.itemId),
  };
}

/** `mirrored`: the right side of the character, where there is room for both: its icons on the outside too. */
function SlotRow({ character, slot, open, onOpen, mirrored }: { character: CharacterData; slot: EquipSlot; open: boolean; onOpen: () => void; mirrored: boolean }) {
  const { t, pick } = useI18n();
  const { items } = useSite();
  const { worn, item, done, target, wish } = useSlot(character, slot);
  const next = target && items[target.itemId!];
  return (
    <button
      type="button"
      data-slot={slot}
      aria-expanded={open}
      className={`-mx-2 flex min-h-15 w-[calc(100%+1rem)] items-center gap-3 px-2 py-2 text-left rounded hover:bg-panel-2 ${mirrored ? "xl:flex-row-reverse xl:text-right" : ""} ${open ? "bg-panel-2 shadow-[inset_0_0_0_1px_var(--color-gold)]" : ""}`}
      onClick={onOpen}
    >
      <ItemIcon item={item} size={44} />
      <span className="min-w-0 flex-1 leading-snug">
        <span className="line-clamp-2 font-medium" style={{ color: item ? qualityColor(item.quality) : "var(--color-dim)" }}>
          {item ? pick(item.name) : worn ? t("item.number", { n: String(worn.itemId) }) : t("gear.empty")}
        </span>
        <span className={`flex flex-wrap items-baseline gap-x-2.5 text-[0.875rem] text-dim ${mirrored ? "xl:justify-end" : ""}`}>
          <span>{t(slotKey(slot))}{item?.itemLevel ? `, ${item.itemLevel}` : ""}</span>
          {wish && (wish.gain ?? 0) > 0 ? <Gain value={wish.gain} /> : null}
        </span>
      </span>
      {done ? <BisMark /> : next ? (
        <>
          <span className="relative shrink-0">
            <ItemIcon item={next} size={32} className="align-top" />
            <Star size={16} className="absolute -bottom-1.5 -right-1.5" />
          </span>
          <span className="sr-only">{t("gear.missing", { item: pick(next.name) })}</span>
        </>
      ) : null}
    </button>
  );
}

function SlotDetail({ character, slot }: { character: CharacterData; slot: EquipSlot }) {
  const { t, pick, pct, lang } = useI18n();
  const { items, bis } = useSite();
  const { worn, item, done, target, wish } = useSlot(character, slot);
  const { data: top } = useData<TopGearFile>("top-gear.json");
  const spec = top?.specs[character.specKey];
  const best = topFor(slot, spec, items).slice(0, 4);
  const others = othersFor(slot, character, items, target?.itemId ?? undefined).slice(0, 4);
  const targetItem = target ? items[target.itemId!] : undefined;
  const replaced = (wish?.replaces ?? []).map((id) => items[id]).filter(Boolean);
  // The other ring, or both weapons for a two-hander
  const elsewhere = replaced.some((i) => i.id !== worn?.itemId);
  const dark = wish?.gain === null && targetItem ? [...replaced, targetItem].find((i) => i.spellPowerUnknown) : undefined;
  const guide = pick(bis[character.specKey]?.name);
  return (
    <div data-slot-detail={slot} className="space-y-6">
      <h3 className="text-heading">{t(slotKey(slot))}</h3>
      <Block title={t("gear.worn")}>
        {worn ? <ItemLink id={worn.itemId}>{item?.itemLevel ? t("item.level", { n: item.itemLevel }) : null}{worn.enchant ? <span className="block text-gain">{pick(worn.enchant)}</span> : null}</ItemLink> : <p className="text-dim">{t("gear.empty")}</p>}
        {done ? <p className="mt-2"><BisMark>{t("gear.done")}</BisMark></p> : null}
      </Block>
      {target && targetItem ? (
        <Block title={<BisMark>{t("bis.long")}</BisMark>}>
          <ItemLink id={targetItem.id}><Sources item={targetItem} /></ItemLink>
          {target.curated ? null : <p className="mt-2 text-[0.9375rem] text-dim">{t("gear.ourPick", { spec: guide })}</p>}
          {elsewhere ? <p className="mt-2 text-[0.9375rem] text-dim">{t("gear.inPlaceOf", { item: new Intl.ListFormat(lang).format(replaced.map((i) => pick(i.name))) })}</p> : null}
          <p className="mt-2">
            {dark ? <span className="text-dim">{t("gear.noSpellPower", { item: pick(dark.name) })}</span> : <Gain value={wish?.gain ?? null} offHand={!!wish && needsOneHander(wish, targetItem)} />}
            {(wish?.gain ?? 0) > 0 ? <span className="text-dim"> {t("gain.whole")}</span> : null}
          </p>
          <Diff from={replaced} to={targetItem} />
        </Block>
      ) : null}
      {others.length ? (
        <Block title={t("gear.others")}>
          <ul className="space-y-3">
            {others.map((w) => (
              <li key={w.itemId} className="flex items-center justify-between gap-3">
                <ItemLink id={w.itemId} size={36}><Sources item={items[w.itemId]} short /></ItemLink>
                {w.isBis ? <BisMark /> : <Gain value={w.gain} offHand={needsOneHander(w, items[w.itemId])} />}
              </li>
            ))}
          </ul>
        </Block>
      ) : null}
      {best.length && spec ? (
        <Block title={t("gear.top", { n: spec.players })}>
          <ul className="space-y-3">
            {best.map((b) => (
              <li key={b.id} className="flex items-center justify-between gap-3">
                <ItemLink id={b.id} size={36} />
                <span>{pct(b.share)}</span>
              </li>
            ))}
          </ul>
        </Block>
      ) : null}
    </div>
  );
}

function Block({ title, children }: { title: ReactNode; children: ReactNode }) {
  return (
    <div>
      <h4 className="mb-2.5 text-[0.9375rem] text-dim">{title}</h4>
      {children}
    </div>
  );
}

function Diff({ from, to }: { from: Item[]; to: Item }) {
  const { num } = useI18n();
  const statName = useStatName();
  const diff = statDiff(from, to);
  if (!diff?.length) return null;
  return (
    <ul className="mt-2 columns-2 gap-4 text-[0.9375rem] leading-relaxed">
      {diff.map((d) => (
        <li key={d.stat} className={d.diff > 0 ? "text-gain" : "text-loss"}>{d.diff > 0 ? "+" : "−"}{num(Math.abs(d.diff))} {statName(d.stat)}</li>
      ))}
    </ul>
  );
}

/** While no slot is chosen: where to go for this raider. */
function Targets({ character }: { character: CharacterData }) {
  const { t, pick } = useI18n();
  const { items, loot, bis } = useSite();
  const date = useDate();
  const targets = useMemo(() => targetsFor(character.wishlist, items).filter((x) => x.bis.length).slice(0, 6), [character, items]);
  const spec = bis[character.specKey];
  return (
    <div className="well p-5" data-targets>
      <h3 className="text-sub">{t("targets.title")}</h3>
      {targets.length ? (
        <ul className="rows mt-1">
          {targets.map((x) => {
            const found = findBoss(loot, x.raid, x.boss);
            return found ? (
              <li key={`${x.raid}/${x.boss}`} className="flex items-center justify-between gap-3 py-2.5">
                <a href={href("loot", x.raid, x.boss)} className="tap group min-w-0 leading-snug">
                  <span className="block font-medium underline-offset-4 group-hover:underline">{pick(found.boss.name)}</span>
                  <span className="block text-[0.875rem] text-dim">{pick(found.raid.name)}</span>
                </a>
                <span className="flex shrink-0 gap-2.5">{x.bis.slice(0, 4).map((id) => <ItemMini key={id} id={id} size={34} />)}</span>
              </li>
            ) : null;
          })}
        </ul>
      ) : <p className="mt-2 text-dim">{t("targets.none")}</p>}
      {spec?.source ? (
        <p className="mt-4 border-t border-rule pt-4 text-[0.9375rem] text-dim">
          <a href={href("bis", character.specKey)} className="link">{t("targets.list", { spec: pick(spec.name) })}</a>
          {spec.source.updated ? <> {t("targets.updated", { source: spec.source.name, date: date(spec.source.updated) })}</> : null}
        </p>
      ) : null}
    </div>
  );
}
