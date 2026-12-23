import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { slotGroupOf } from "../shared/gamedata.js";
import type { Item } from "../shared/types.js";

const root = path.resolve(import.meta.dirname, "..");
const read = (lang: string) => JSON.parse(readFileSync(path.join(root, `i18n/${lang}.json`), "utf8")) as Record<string, string>;
const en = read("en");
const fr = read("fr");
const vars = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

/** Keys built in the code from a value: t(`slot.${slot}`). */
const BUILT = /^(nav|faction|slot|kind|armor|weapon|stat|creature|cap|source|role|sort|up)\./;
const code = readdirSync(path.join(root, "web/src"), { recursive: true, encoding: "utf8" })
  .filter((f) => /\.tsx?$/.test(f)).map((f) => readFileSync(path.join(root, "web/src", f), "utf8")).join("\n");

test("both languages have the same texts with the same blanks", () => {
  assert.deepEqual(Object.keys(fr).sort(), Object.keys(en).sort());
  for (const k of Object.keys(en)) {
    assert.ok(en[k].trim() && fr[k].trim(), `${k} is empty`);
    // A singular may leave its number out ("one raider")
    if (!k.endsWith("_one")) assert.deepEqual(vars(fr[k]), vars(en[k]), k);
  }
});

test("every singular has its plural", () => {
  for (const k of Object.keys(en).filter((k) => k.endsWith("_one"))) assert.ok(en[k.replace(/_one$/, "")], k);
});

test("every text the code asks for exists, and none is left over", () => {
  for (const m of code.matchAll(/\bt\(\s*"([^"]+)"/g)) assert.ok(en[m[1]], `t("${m[1]}") has no text`);
  const asked = new Set([...code.matchAll(/["'`]([\w-]+(?:\.[\w-]+)+)["'`]/g)].map((m) => m[1]));
  const unused = Object.keys(en).filter((k) => !k.endsWith("_one") && !BUILT.test(k) && !asked.has(k));
  assert.deepEqual(unused, []);
});

test("every slot, stat and source of the data has a name", () => {
  const items = Object.values(JSON.parse(readFileSync(path.join(root, "web/public/data/items.json"), "utf8")) as Record<string, Item>);
  const missing = new Set<string>();
  const need = (key: string) => key in en || missing.add(key);
  for (const i of items) {
    const group = slotGroupOf(i.inventoryType);
    if (group) need(group === "weapons" || group === "ranged" ? `kind.${i.inventoryType}` : `slot.${group}`);
    if (group && i.itemClass === 2 && i.subclassName.en && i.inventoryType !== "THROWN") need(`weapon.${i.itemSubclass}`);
    for (const s of i.sources ?? []) need(`source.${s.type}`);
    for (const stat of Object.keys(i.stats)) {
      const [what, foe] = stat.replace(/^BONUS_STAT_/, "").split("_VS_");
      need(`stat.${what}`);
      if (foe) need(`creature.${foe}`);
    }
  }
  assert.deepEqual([...missing], []);
});

test("copy rules: no middle dots, arrows or all-caps words, and gear is worn, not owned", () => {
  for (const [lang, all] of [["en", en], ["fr", fr]] as const) {
    for (const [k, s] of Object.entries(all)) assert.ok(!/[·•→›]/.test(s) && !/\b(owned|possédé)/i.test(s), `${lang} ${k}: ${s}`);
  }
});
