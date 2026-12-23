#!/usr/bin/env node
/**
 * Smoke check of the built site in a real browser: every page at phone and desktop widths, in French
 * and English, as Alliance and as Horde. Fails on script errors, console errors, a page wider than the
 * screen, missing parts, text lying on an icon or under the banner, an item outside the neutral dark,
 * links and buttons too small for a finger on phones, and "NaN" / "undefined" / "null" / "0 to 0 damage"
 * or a word written twice ("Thrown, thrown") shown as text.
 *
 *   npm run build && npx vite preview --port 4173 &
 *   node scripts/check-pages.cjs            (WIDTHS=360,1440, SIDES=horde, ONLY=loot,item, PICTURES=1 and BASE_URL can be set)
 *
 * Needs Playwright (preinstalled in Claude's container; elsewhere: npm i -D playwright && npx playwright install chromium).
 */
const { chromium } = require("playwright");

const BASE = process.env.BASE_URL || "http://localhost:4173/";
const WIDTHS = (process.env.WIDTHS || "360,768,1280").split(",").map(Number);
/** ONLY=loot,item checks the routes with one of these words. */
const ONLY = process.env.ONLY?.split(",");
/** Item icons and portraits come from Blizzard. PICTURES=1 loads them for real and counts those that fail. */
const PICTURES = process.env.PICTURES === "1";
const RENDER = /render\.worldofwarcraft\.com/;
const pictures = { loaded: 0, failed: new Set() };
const LANGS = ["fr", "en"];
const SIDES = (process.env.SIDES || "alliance,horde").split(",");
/** How long a page or a part of it may take to appear, and how many width/language pairs run side by side. */
const WAIT = 4000;
const PARALLEL = 4;
/** Below this width the menu is the bottom bar; from it, the links on the beam. */
const DESKTOP = 1024;
/** The keyboard on the first link to an item: its tooltip opens. */
const onItem = async (page) => {
  await page.keyboard.press("Tab");
  await page.locator("main a[href^='#/item/']").filter({ visible: true }).first().focus();
};

/**
 * route: hash route; {names} are filled from the site's data (see `known`); a check is left out when there is none.
 * page: expected data-page. expect: selectors that must appear (wide: on a large screen). me: the character chosen in this browser.
 * click / keys / act + expectAfter / gone: one interaction, what it must show, what must no longer be there.
 * change: [file, (data) => data], another answer for one of the site's files. breaks: script errors are expected.
 */
const CHECKS = [
  { route: "#/", page: "home", expect: ["[data-raid] [href='#/character/{raider}']", "[data-me=pick]"] },
  { route: "#/", me: "{raider}", page: "home", expect: ["[data-me='{raider}'] [href^='#/item/']"] },
  { route: "#/", me: "999999", page: "home", expect: ["[data-me=pick]"] },
  { route: "#/", page: "home", expect: [], keys: ["/", "{raiderName}"], expectAfter: ["dialog[open] [role=option]"] },
  // The switch in the header: the other side at once, and still there on the next visit
  { route: "#/", page: "home", expect: ["[data-side][aria-pressed=true]"], act: changeSide, expectAfter: [".flag"] },
  { route: "#/raiders", page: "raiders", expect: ["[href='#/character/{raider}']"] },
  { route: "#/raiders?role=healer&sort=bis", page: "raiders", expect: ["[href^='#/character/']"] },
  { route: "#/raiders?name=zzzz", page: "raiders", expect: ["[data-empty] button"] },
  { route: "#/character/{raider}", page: "character", expect: ["[data-slot=head]", "[data-targets]"], click: "[data-slot=head]", expectAfter: ["[data-slot-detail=head] [href^='#/item/']"] },
  { route: "#/character/{pictured}", page: "character", expect: ["[data-stage] img"] },
  { route: "#/character/{raider}", page: "character", change: ["characters/{raider}.json", (c) => ({ ...c, picture: undefined })], expect: ["[data-stage] svg"] },
  { route: "#/character/{raider}?slot=trinket_1", page: "character", expect: ["[data-slot-detail=trinket_1]"] },
  { route: "#/character/{dualSpec}", page: "character", expect: ["[data-second-spec] a[href^='#/bis/']"] },
  { route: "#/character/{raider}", page: "character", change: ["characters/{raider}.json", (c) => ({ ...c, otherSpecGear: true })], expect: ["[data-other-spec]"] },
  { route: "#/character/999999", page: "character", expect: ["[data-empty] a"] },
  // A file that is not what the page expects: the page says so, the menu stays
  { route: "#/character/{raider}", page: "character", change: ["characters/{raider}.json", () => ({})], breaks: true, expect: ["main [role=alert] button", "nav [href='#/loot']"] },
  { route: "#/loot", page: "loot", expect: ["[href='#/loot/{raid}/{boss}']"] },
  { route: "#/loot/{raid}", page: "loot", expect: ["[href='#/loot/{raid}/{boss}']"] },
  { route: "#/loot/{raid}/{boss}", page: "boss", expect: ["[href='#/item/{drop}']", "[href^='#/character/']"] },
  { route: "#/loot/{newBoss}", page: "boss", expect: ["[data-group=unknown] [href='#/item/{newDrop}']"] },
  { route: "#/loot/nope/nope", page: "boss", expect: ["[data-empty] a"] },
  { route: "#/item/{drop}", page: "item", expect: ["[href^='#/character/']", "[href='#/loot/{raid}/{boss}']"] },
  { route: "#/item/{token}", page: "item", expect: ["[data-pieces] [href^='#/item/']"] },
  { route: "#/item/{noRange}", page: "item", expect: [".tooltip"] },
  { route: "#/item/{newDrop}", page: "item", expect: ["[data-no-stats]"] },
  { route: "#/item/{noSpellPower}", page: "item", expect: [".tooltip [data-no-spell-power]"] },
  { route: "#/item/{thrown}", page: "item", expect: [] },
  { route: "#/item/1", page: "item", expect: ["[data-empty] a"] },
  { route: "#/bis", page: "bis", expect: ["[href='#/bis/warrior-protection']"] },
  { route: "#/bis/warrior-protection", page: "bis-spec", expect: ["[data-list='0']"], click: "[data-pick='1']", expectAfter: ["[data-list='1']"] },
  { route: "#/bis/nope", page: "bis-spec", expect: ["[data-empty] a"] },
  // A tooltip opened by the keyboard closes with Escape, the search with the Back button
  { route: "#/bis/warrior-protection", page: "bis-spec", expect: [], act: onItem, expectAfter: ["[role=tooltip]"] },
  { route: "#/bis/warrior-protection", page: "bis-spec", expect: [], act: async (page) => (await onItem(page), await page.keyboard.press("Escape")), gone: ["[role=tooltip]"] },
  { route: "#/raiders", page: "raiders", expect: [], act: async (page) => (await page.evaluate(() => (location.hash = "#/loot")), await page.waitForSelector("[data-page=loot]"), await page.keyboard.press("/"), await page.waitForSelector("dialog[open]"), await page.goBack()), gone: ["dialog[open]"] },
  // Names as long as the game allows, gear that couldn't be read for a while
  ...["#/", "#/raiders", "#/character/{raider}", "#/loot/{raid}/{boss}", "#/item/{drop}", "#/bis/{spec}"].map((route) => ({ route, me: "{raider}", expect: [], change: ["roster.json", longNames] })),
  // The address of a page of the parse site that was here in December
  { route: "#/consumables", page: "home", expect: [] },
];

async function changeSide(page) {
  const worn = () => page.evaluate(() => document.documentElement.dataset.faction);
  const before = await worn();
  await page.click("[data-side][aria-pressed=false]");
  await page.waitForFunction((side) => document.documentElement.dataset.faction !== side, before, { timeout: WAIT });
  await page.evaluate(() => Promise.all(document.querySelector(".flag").getAnimations().map((a) => a.finished)));
  const chosen = await page.evaluate(() => localStorage.getItem("faction"));
  if (chosen !== (await worn())) throw new Error("the choice of a side isn't remembered");
}

function longNames(roster) {
  return roster.map((r) => ({ ...r, name: "Maximilianusrex", surname: "Schwarzwaldmeister", stale: true }));
}

/** Real ids and names for the {blanks}. */
async function known() {
  const read = async (file) => (await fetch(new URL(`data/${file}`, BASE))).json();
  const [roster, loot, demand, items] = await Promise.all(["roster.json", "loot.json", "demand.json", "items.json"].map(read));
  const characters = await Promise.all(roster.map((r) => read(`characters/${r.id}.json`)));
  const raid = loot[0];
  const boss = raid.bosses.at(-1);
  const wanted = (e) => demand[e.itemId]?.want.length > 0;
  const drops = loot.flatMap((r) => r.bosses.flatMap((b) => b.items.map((e) => ({ at: `${r.id}/${b.id}`, id: e.itemId, nobody: !wanted(e) }))));
  const fresh = drops.find((d) => d.nobody && items[d.id]?.statsUnknown);
  return {
    raider: roster[0].id, raiderName: roster[0].name, spec: roster[0].specKey, raid: raid.id, boss: boss.id,
    drop: boss.items.find((e) => wanted(e) && !e.tokenFor).itemId,
    dualSpec: characters.find((c) => c.otherSpec)?.id, pictured: characters.find((c) => c.picture)?.id,
    // A drop so new that nobody knows its stats
    newDrop: fresh?.id, newBoss: fresh?.at,
    noSpellPower: Object.values(items).find((i) => i.spellPowerUnknown)?.id,
    thrown: Object.values(items).find((i) => i.inventoryType === "THROWN")?.id,
    // A weapon known by its damage per second only
    noRange: Object.values(items).find((i) => i.weapon && !i.weapon.max)?.id,
    token: loot.flatMap((r) => r.bosses.flatMap((b) => b.items)).find((e) => e.tokenFor && wanted(e)).itemId,
  };
}

async function main() {
  const names = await known();
  const fill = (v) => (typeof v === "string" ? v.replace(/\{(\w+)\}/g, (_, k) => names[k]) : Array.isArray(v) ? v.map(fill) : v);
  const possible = CHECKS.filter((c) => (c.route.match(/\w+(?=\})/g) ?? []).every((k) => names[k] !== undefined || void console.log(`Left out ${c.route}: nothing like that in the data`)));
  const checks = possible.filter((c) => !ONLY || ONLY.some((word) => c.route.includes(word))).map((c) => Object.fromEntries(Object.entries(c).map(([k, v]) => [k, fill(v)])));

  const browser = await chromium.launch();
  const jobs = SIDES.flatMap((side) => LANGS.flatMap((lang) => WIDTHS.map((width) => ({ side, lang, width }))));
  const failures = [];
  const next = jobs.values();
  await Promise.all(
    Array.from({ length: Math.min(PARALLEL, jobs.length) }, async () => {
      for (const { side, lang, width } of next) {
        const context = await browser.newContext({ viewport: { width, height: 900 } });
        await context.addInitScript(([l, f]) => (localStorage.setItem("lang", l), localStorage.setItem("faction", f)), [lang, side]);
        if (PICTURES) {
          context.on("response", (r) => RENDER.test(r.url()) && (r.ok() ? pictures.loaded++ : pictures.failed.add(new URL(r.url()).pathname)));
        } else {
          await context.route(RENDER, (r) => r.fulfill({ status: 200, contentType: "image/svg+xml", body: "<svg xmlns='http://www.w3.org/2000/svg'/>" }));
        }
        for (const check of checks) {
          for (const why of await visit(context, check, width)) failures.push(`${side} ${lang} ${width}px ${check.route}${check.me ? ` (me: ${check.me})` : ""}: ${why}`);
        }
        await context.close();
      }
    }),
  );
  await browser.close();

  const runs = jobs.length * checks.length;
  if (PICTURES) {
    console.log(`Pictures from Blizzard: ${pictures.loaded} loaded, ${pictures.failed.size} failed`);
    for (const p of pictures.failed) console.log(`- ${p.includes("/icons/") ? p : "a portrait"}`);
    // One picture missing on Blizzard's side is not our problem; many are
    if (!pictures.loaded || pictures.failed.size > pictures.loaded * 0.02) failures.push("too many pictures don't load");
  }
  if (failures.length) {
    console.log(`FAIL: ${failures.length} problem(s) in ${runs} page loads`);
    for (const f of failures.sort()) console.log(`- ${f}`);
    process.exit(1);
  }
  console.log(`PASS: ${runs} page loads (${checks.length} checks × ${WIDTHS.join("/")} px × ${LANGS.join("/")} × ${SIDES.join("/")})`);
}

/** Loads one page and returns what is wrong with it. */
async function visit(context, check, width) {
  const problems = [];
  const page = await context.newPage();
  if (!check.breaks) {
    page.on("pageerror", (e) => problems.push(`page error: ${e.message}`));
    page.on("console", (m) => m.type() === "error" && !RENDER.test(m.location().url) && problems.push(`console: ${m.text()}`));
  }
  if (check.change) {
    const [file, change] = check.change;
    await page.route(`**/data/${file}*`, async (r) => r.fulfill({ json: change(await (await r.fetch()).json()) }));
  }
  if (check.me) await page.addInitScript((id) => localStorage.setItem("me", id), check.me);
  else await page.addInitScript(() => localStorage.removeItem("me"));
  // A table for computers and cards for phones can both be in the page: one of them has to be visible
  const need = (sel, why) => page.locator(sel).filter({ visible: true }).first().waitFor({ timeout: WAIT }).catch(() => problems.push(why));
  try {
    await page.goto(new URL(check.route, BASE).href);
    await page.waitForSelector(check.page && !check.breaks ? `[data-page="${check.page}"]` : "main > *", { timeout: WAIT });
    for (const sel of [...check.expect, ...(width >= DESKTOP ? (check.wide ?? []) : [])]) await need(sel, `missing ${sel}`);
    if (check.click) await page.click(check.click, { timeout: WAIT }).catch(() => problems.push(`cannot click ${check.click}`));
    for (const keys of check.keys ?? []) await page.keyboard.type(keys);
    await check.act?.(page);
    for (const sel of check.expectAfter ?? []) await need(sel, `then missing ${sel}`);
    for (const sel of check.gone ?? []) await page.locator(sel).waitFor({ state: "hidden", timeout: WAIT }).catch(() => problems.push(`still there: ${sel}`));
    await page.waitForLoadState("networkidle");
    problems.push(...(await page.evaluate(inspect, width >= DESKTOP)));
  } catch (e) {
    problems.push(e.message.split("\n")[0]);
  }
  await page.close();
  return problems;
}

/** Runs in the page. */
function inspect(desktop) {
  const out = [];
  const de = document.documentElement;
  const visible = (el) => !!el && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== "hidden";
  const wider = de.scrollWidth - de.clientWidth;
  if (wider > 0) out.push(`page is ${wider}px wider than the screen`);
  const bad = document.body.innerText.match(/\b(NaN|undefined|null|0 (to|à) 0)\b/);
  if (bad) out.push(`shows "${bad[0]}"`);
  const twice = document.body.innerText.match(/(?<!\p{L})(\p{L}[\p{L} ]+), \1(?![\p{L}'’])/iu);
  if (twice) out.push(`says it twice: "${twice[0]}"`);
  const bottom = document.querySelector("nav[data-nav=bottom]");
  if (visible(document.querySelector("[data-nav=top]")) !== desktop) out.push(desktop ? "menu not visible" : "large menu visible on a small screen");
  if (visible(bottom) === desktop) out.push(desktop ? "bottom menu visible on a large screen" : "bottom menu not visible");
  if (visible(bottom) && bottom.scrollWidth > bottom.clientWidth) out.push("bottom menu overflows");
  const covered = [...document.querySelectorAll("a > .item-icon")].filter((icon) => {
    const text = icon.parentElement.nextElementSibling;
    return visible(icon) && visible(text) && text.getBoundingClientRect().left < icon.getBoundingClientRect().right;
  });
  if (covered.length) out.push(`${covered.length} icon(s) under the text beside them`);
  if (document.querySelectorAll("h1").length !== 1) out.push("not exactly one main title");
  // The banner hangs in front of everything: nothing to read may lie under it
  const flag = document.querySelector(".flag").getBoundingClientRect();
  const under = [...document.querySelectorAll("main h1, main p, main h2, .window, .plates, main button, .beam a, .beam button")].filter((el) => {
    if (!visible(el)) return false;
    const range = document.createRange();
    range.selectNodeContents(el);
    return [...(el.matches("h1, h2, p") ? range.getClientRects() : [el.getBoundingClientRect()])].some((r) => r.width && r.left < flag.right - 1 && r.right > flag.left + 1 && r.top < flag.bottom - 1 && r.bottom > flag.top + 1);
  });
  if (under.length) out.push(`${under.length} thing(s) under the banner, first: ${under[0].tagName.toLowerCase()} ${under[0].className}`);
  const bare = [...document.querySelectorAll("main a[href^='#/item/'], main .item-icon")].filter((el) => visible(el) && !el.closest(".neutral, .list, .slot, .doll"));
  if (bare.length) out.push(`${bare.length} item(s) outside the neutral dark`);
  if (!desktop) {
    // What answers a finger: the element, and the invisible border that .tap adds around it
    const area = (el) => {
      const { width, height } = el.getBoundingClientRect();
      const around = getComputedStyle(el, "::after");
      const more = (a, b) => (around.position === "absolute" ? Math.max(0, -parseFloat(around[a]) - parseFloat(around[b])) : 0);
      return [width + more("left", "right"), height + more("top", "bottom")];
    };
    const big = (el) => area(el).every((n) => n >= 43.5);
    // An icon and a name side by side can lead to the same page: one big enough will do. Links inside a sentence don't count
    const twin = (el) => el.href && [...(el.parentElement?.parentElement?.querySelectorAll("a[href]") ?? [])].some((a) => a !== el && a.href === el.href && big(a));
    const small = [...document.querySelectorAll("main button, main select, main input, main a[href], header button, header a[href], dialog[open] button")]
      .filter((el) => visible(el) && getComputedStyle(el).display !== "inline" && !big(el) && !twin(el));
    // Never its text: it can be a player's name, and the logs on GitHub are public
    if (small.length) out.push(`${small.length} too small for a finger, first: ${small[0].tagName.toLowerCase()} ${small[0].getAttribute("href") ?? small[0].className} ${area(small[0]).map(Math.round).join(" × ")} px`);
  }
  return out;
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
