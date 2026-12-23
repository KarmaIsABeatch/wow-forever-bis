/**
 * The raider's sheet, laid out as in the game: slots down both sides, the raider between them, weapons underneath.
 * Every slot says what is worn, which BiS piece is still missing and what it would bring. Choosing one shows where
 * the piece drops, other upgrades and what top players wear there: in the raider's place, or, on a phone, under the
 * slot, in a list that follows the raider and two columns of icons.
 */
import { useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useData } from "../../data";
import { useI18n } from "../../i18n";
import { href, setQuery, useRoute } from "../../router";
import { useSite } from "../../site";
import { BisMark, calm, ClassSign, fullName, Gain, IconClose, ItemIcon, ItemLink, MarkDown, MarkUp, Rich, Sources, Star, useMedia, useStatName } from "../../ui";
import { classColor, qualityColor } from "../../../../shared/colors";
import { othersFor, statDiff, topFor } from "../../../../shared/compare";
import { needsOneHander } from "../../../../shared/demand";
import { groupOfSlot } from "../../../../shared/gamedata";
import type { CapStatus, CharacterData, EquipSlot, Item, TopGearFile } from "../../../../shared/types";

const LEFT: EquipSlot[] = ["head", "neck", "shoulder", "back", "chest", "wrist"];
const RIGHT: EquipSlot[] = ["hands", "waist", "legs", "feet", "finger_1", "finger_2", "trinket_1", "trinket_2"];
const ARMS: EquipSlot[] = ["main_hand", "off_hand", "ranged"];
const ALL = [...LEFT, ...RIGHT, ...ARMS];

export function Gear({ character }: { character: CharacterData }) {
  const { t } = useI18n();
  const { query } = useRoute();
  const wide = useMedia("(width >= 64rem)");
  const slot = ALL.find((s) => s === query.get("slot")) ?? null;
  const Sheet = wide ? WideSheet : NarrowSheet;
  return (
    <section className="window" aria-label={t("gear.title")}>
      <Sheet character={character} slot={slot} choose={(s) => setQuery({ slot: s })} />
    </section>
  );
}

function How() {
  const { t } = useI18n();
  return <p className="mb-4 max-w-[95ch] text-[0.9375rem] text-dim">{t("gear.how")}</p>;
}

interface SheetProps {
  character: CharacterData;
  slot: EquipSlot | null;
  choose: (slot: EquipSlot | null) => void;
}

/** A computer: everything at once, one row of slots facing the other. */
function WideSheet({ character, slot, choose }: SheetProps) {
  const { t } = useI18n();
  // Icons on the outside: those of the right column, and the last weapon under it, are on the right
  const cards = (slots: EquipSlot[]) =>
    slots.map((s) => <li key={s}><SlotCard character={character} slot={s} open={s === slot} onOpen={() => choose(s === slot ? null : s)} mirrored={slots === RIGHT || s === "ranged"} /></li>);
  return (
    <>
      <How />
      <div className="sheet">
        <ul className="side">
          {cards(LEFT)}
          <li className="numbers"><Numbers character={character} /></li>
        </ul>
        <div className="middle">
          {slot ? (
            <div className="neutral absolute inset-0 overflow-y-auto border-2 border-trim p-4">
              <button type="button" aria-label={t("gear.close")} className="absolute right-1 top-1 flex h-11 w-11 items-center justify-center text-dim hover:text-ink" onClick={() => choose(null)}>
                <IconClose />
              </button>
              <SlotDetail character={character} slot={slot} />
            </div>
          ) : <Stage character={character} />}
        </div>
        <ul className="side">{cards(RIGHT)}</ul>
        <ul className="arms">{cards(ARMS)}</ul>
      </div>
    </>
  );
}

/** A phone: the raider as in the game first, then the slots one under the other. An icon leads to its slot. */
function NarrowSheet({ character, slot, choose }: SheetProps) {
  const list = useRef<HTMLUListElement>(null);
  const goTo = (s: EquipSlot) => {
    choose(s);
    list.current?.querySelector(`[data-slot=${s}]`)?.scrollIntoView({ block: "start", behavior: calm() ? "auto" : "smooth" });
  };
  const icons = (slots: EquipSlot[], area: string) => (
    <ul style={{ gridArea: area }}>{slots.map((s) => <li key={s}><SlotIcon character={character} slot={s} onOpen={() => goTo(s)} /></li>)}</ul>
  );
  return (
    <>
      <div className="doll">
        {icons(LEFT, "left")}
        <Stage character={character} style={{ gridArea: "stage" }} />
        {icons(RIGHT, "right")}
        {icons(ARMS, "arms")}
      </div>
      <div className="my-5"><Numbers character={character} /></div>
      <How />
      <ul ref={list} className="grid items-start gap-2 sm:grid-cols-2">
        {ALL.map((s) => (
          <li key={s}>
            <SlotCard character={character} slot={s} open={s === slot} onOpen={() => choose(s === slot ? null : s)} />
            {s === slot ? <div className="neutral mt-1 p-4"><SlotDetail character={character} slot={s} /></div> : null}
          </li>
        ))}
      </ul>
    </>
  );
}

/** The raider as they stand in the game, or their class's sign where the game gives no picture. */
function Stage({ character, style }: { character: CharacterData; style?: CSSProperties }) {
  const { t } = useI18n();
  const [broken, setBroken] = useState(false);
  return (
    <div data-stage className="stage" style={style}>
      {character.picture && !broken
        ? <img src={character.picture} alt={t("gear.picture", { name: fullName(character) })} decoding="async" onError={() => setBroken(true)} />
        : <span style={{ color: classColor(character.classId) }}><ClassSign classId={character.classId} size={132} /></span>}
    </div>
  );
}

// ---- Slots ----------------------------------------------------------------------

const slotKey = (slot: EquipSlot) => `slot.${slot}`;

/** What is wrong with a slot, or right: the BiS mark, or what the BiS piece would bring. */
function useSlot(character: CharacterData, slot: EquipSlot) {
  const { t, pick } = useI18n();
  const { items } = useSite();
  const worn = character.gear.find((g) => g.slot === slot);
  const item = worn && items[worn.itemId];
  // A ring or trinket can sit in the other slot: the slot is done when what it holds is a BiS piece
  const group = groupOfSlot(slot);
  const done = !!worn && character.bis.some((b) => b.itemId === worn.itemId && groupOfSlot(b.slot) === group);
  const missing = character.bis.filter((b) => b.itemId !== null && !b.worn && groupOfSlot(b.slot) === group);
  const target = done ? undefined : (missing.find((b) => b.slot === slot) ?? missing[0]);
  return {
    worn, item, done, target,
    name: item ? pick(item.name) : worn ? t("item.number", { n: String(worn.itemId) }) : t("gear.empty"),
    next: target ? items[target.itemId!] : undefined,
    wish: target && character.wishlist.find((w) => w.itemId === target.itemId),
  };
}

/** `mirrored`: on the raider's other side, its icon stays on the outside. */
function SlotCard({ character, slot, open, onOpen, mirrored = false }: { character: CharacterData; slot: EquipSlot; open: boolean; onOpen: () => void; mirrored?: boolean }) {
  const { t, pick } = useI18n();
  const { item, name, done, next, wish } = useSlot(character, slot);
  const line = `flex items-center gap-x-1.5 ${mirrored ? "flex-row-reverse" : ""}`;
  return (
    <button type="button" data-slot={slot} aria-expanded={open} className={`slot ${mirrored ? "flex-row-reverse text-right" : ""}`} onClick={onOpen}>
      <ItemIcon item={item} slot={slot} size={52} />
      <span className="min-w-0 flex-1 leading-snug">
        <span className={`flex justify-between gap-x-3 text-[0.875rem] text-dim ${mirrored ? "flex-row-reverse" : ""}`}>
          <span>{t(slotKey(slot))}{item?.itemLevel ? `, ${item.itemLevel}` : ""}</span>
          {next && wish ? <Gain value={wish.gain} offHand={needsOneHander(wish, next)} /> : null}
        </span>
        <span className="line-clamp-2 font-medium" style={{ color: item ? qualityColor(item.quality) : "var(--dim)" }}>{name}</span>
        {done ? <span className={line}><BisMark>{t("bis.long")}</BisMark></span> : next ? (
          <span className={line}>
            <Star size={16} />
            <span className="sr-only">{t("gear.missing")}: </span>
            <span className="line-clamp-2 min-w-0" style={{ color: qualityColor(next.quality) }}>{pick(next.name)}</span>
          </span>
        ) : null}
      </span>
    </button>
  );
}

/** A slot beside the raider on a phone: the icon worn, with the star once it is the BiS piece. */
function SlotIcon({ character, slot, onOpen }: { character: CharacterData; slot: EquipSlot; onOpen: () => void }) {
  const { t } = useI18n();
  const { item, name, done } = useSlot(character, slot);
  return (
    <button type="button" className="relative block" aria-label={`${t(slotKey(slot))}: ${name}${done ? `, ${t("bis.long")}` : ""}`} onClick={onOpen}>
      <ItemIcon item={item} slot={slot} size={48} className="align-top" />
      {done ? <Star size={20} className="absolute -bottom-1 -right-1 drop-shadow-[0_0_1px_#000]" /> : null}
    </button>
  );
}

function SlotDetail({ character, slot }: { character: CharacterData; slot: EquipSlot }) {
  const { t, pick, pct, lang } = useI18n();
  const { items, bis } = useSite();
  const { worn, item, done, target, next, wish } = useSlot(character, slot);
  const { data: top } = useData<TopGearFile>("top-gear.json");
  const spec = top?.specs[character.specKey];
  const best = topFor(slot, spec, items).slice(0, 4);
  const others = othersFor(slot, character, items, target?.itemId ?? undefined).slice(0, 4);
  const replaced = (wish?.replaces ?? []).map((id) => items[id]).filter(Boolean);
  // The other ring, or both weapons for a two-hander
  const elsewhere = replaced.some((i) => i.id !== worn?.itemId);
  const dark = wish?.gain === null && next ? [...replaced, next].find((i) => i.spellPowerUnknown) : undefined;
  const guide = pick(bis[character.specKey]?.name);
  return (
    <div data-slot-detail={slot} className="space-y-6">
      {/* On a phone the slot itself is right above */}
      <h2 className="text-sub max-lg:sr-only">{t(slotKey(slot))}</h2>
      <Block title={t("gear.worn")}>
        {worn ? <ItemLink id={worn.itemId}>{item?.itemLevel ? t("item.level", { n: item.itemLevel }) : null}{worn.enchant ? <span className="block text-gain">{pick(worn.enchant)}</span> : null}</ItemLink> : <p className="text-dim">{t("gear.empty")}</p>}
        {done ? <p className="mt-2 flex gap-1.5 font-medium text-star"><Star size={16} className="mt-1" />{t("gear.done")}</p> : null}
      </Block>
      {target && next ? (
        <Block title={<BisMark>{t("gear.missing")}</BisMark>}>
          <ItemLink id={next.id}><Sources item={next} /></ItemLink>
          {target.curated ? null : <p className="mt-2 text-[0.9375rem] text-dim">{t("gear.ourPick", { spec: guide })}</p>}
          {elsewhere ? <p className="mt-2 text-[0.9375rem] text-dim">{t("gear.inPlaceOf", { item: new Intl.ListFormat(lang).format(replaced.map((i) => pick(i.name))) })}</p> : null}
          <p className="mt-2">
            {dark ? <span className="text-dim">{t("gear.noSpellPower", { item: pick(dark.name) })}</span> : <Gain value={wish?.gain ?? null} offHand={!!wish && needsOneHander(wish, next)} />}
            {(wish?.gain ?? 0) > 0 ? <span className="text-dim"> {t("gain.whole")}</span> : null}
          </p>
          <Diff from={replaced} to={next} />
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
      <h3 className="mb-2 font-sans text-[0.9375rem] font-normal text-dim">{title}</h3>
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
      {diff.map((d) => {
        const Mark = d.diff > 0 ? MarkUp : MarkDown;
        return <li key={d.stat} className={`break-inside-avoid ${d.diff > 0 ? "text-gain" : "text-loss"}`}><Mark size={8} /> {d.diff > 0 ? "+" : "−"}{num(Math.abs(d.diff))} {statName(d.stat)}</li>;
      })}
    </ul>
  );
}

// ---- Talents and caps --------------------------------------------------------------

function Numbers({ character }: { character: CharacterData }) {
  const { t, pick } = useI18n();
  const { bis } = useSite();
  const talents = character.talentPoints.filter((p) => p.points > 0);
  return (
    <div className="space-y-1.5 text-[0.9375rem]">
      {talents.length ? <p>{t("char.talents", { list: talents.map((p) => `${pick(p.name)} ${p.points}`).join(", ") })}</p> : null}
      {character.otherSpec ? (
        <p data-second-spec className="text-dim">
          <Rich text={t("char.secondSpec")} parts={{ spec: <a href={href("bis", character.otherSpec)} className="link tap">{pick(bis[character.otherSpec]?.name)}</a> }} />
        </p>
      ) : null}
      {character.caps?.length ? <ul className="space-y-1.5">{character.caps.map((c) => <Cap key={c.group} cap={c} />)}</ul> : null}
    </div>
  );
}

/** Hit, expertise or defense against the point where more of it stops paying. */
function Cap({ cap }: { cap: CapStatus }) {
  const { t, num, pct } = useI18n();
  const show = cap.group === "DEFENSE" ? num : (n: number) => pct(n);
  // Everyone starts at 300 defense: the bar shows the way from there
  const from = cap.group === "DEFENSE" ? 300 : 0;
  const share = Math.max(0, Math.min(1, (cap.value - from) / (cap.cap - from)));
  return (
    <li>
      <span className="flex justify-between gap-3">
        <span>{t(`cap.${cap.group}`)}</span>
        <span className="text-right">{t(share >= 1 ? "cap.reached" : "cap.of", { value: show(cap.value), cap: show(cap.cap) })}</span>
      </span>
      <span className="bar mt-0.5 h-1.5" aria-hidden><span className={`fill ${share >= 1 ? "bg-gain" : ""}`} style={{ width: `${share * 100}%` }} /></span>
    </li>
  );
}
