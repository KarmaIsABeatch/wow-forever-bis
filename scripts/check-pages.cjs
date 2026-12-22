#!/usr/bin/env node
/**
 * Smoke check of the built site in a real browser: every page at phone and desktop widths, in French
 * and English. Fails on script errors, console errors, a page wider than the screen, missing parts,
 * text lying on an icon, or "NaN" / "undefined" / "null" / "0 to 0 damage" shown as text.
 *
 *   npm run build && npx vite preview --port 4173 &
 *   node scripts/check-pages.cjs            (WIDTHS=375,1440, ONLY=loot,item, PICTURES=1 and BASE_URL can be set)
 *
 * Needs Playwright (preinstalled in Claude's container; elsewhere: npm i -D playwright && npx playwright install chromium).
 */
const { chromium } = require("playwright");

const BASE = process.env.BASE_URL || "http://localhost:4173/";
const WIDTHS = (process.env.WIDTHS || "375,768,1280").split(",").map(Number);
/** ONLY=loot,item checks the routes with one of these words. */
const ONLY = process.env.ONLY?.split(",");
/** Item icons and portraits come from Blizzard. PICTURES=1 loads them for real and counts those that fail. */
const PICTURES = process.env.PICTURES === "1";
const RENDER = /render\.worldofwarcraft\.com/;
const pictures = { loaded: 0, failed: new Set() };
const LANGS = ["fr", "en"];
/** How long a page or a part of it may take to appear, and how many width/language pairs run side by side. */
const WAIT = 4000;
const PARALLEL = 4;
/** Below this width the menu is the bottom bar; from it, the sidebar. */
const DESKTOP = 1024;

/**
 * route: hash route; {names} are filled from the site's data (see `known`).
 * page: expected data-page. expect: selectors that must appear. me: the character chosen in this browser.
 * click / keys + expectAfter: one interaction and what it must show.
 */
const CHECKS = [
  { route: "#/", page: "home", expect: ["svg[role=img]", "[data-me=pick]"] },
  { route: "#/", me: "{raider}", page: "home", expect: ["[data-me='{raider}'] [href^='#/item/']"] },
  { route: "#/", me: "999999", page: "home", expect: ["[data-me=pick]"] },
  { route: "#/", page: "home", expect: [], keys: ["/", "{raiderName}"], expectAfter: ["dialog[open] [role=option]"] },
  { route: "#/raiders", page: "raiders", expect: ["[href='#/character/{raider}']"] },
  { route: "#/raiders?role=healer&sort=bis", page: "raiders", expect: ["[href^='#/character/']"] },
  { route: "#/raiders?name=zzzz", page: "raiders", expect: ["[data-empty] button"] },
  { route: "#/character/{raider}", page: "character", expect: ["[data-slot=head]", "[data-targets]"], click: "[data-slot=head]", expectAfter: ["[data-slot-detail=head] [href^='#/item/']"] },
  { route: "#/character/{raider}?slot=trinket_1", page: "character", expect: ["[data-slot-detail=trinket_1]"] },
  { route: "#/character/999999", page: "character", expect: ["[data-empty] a"] },
  { route: "#/loot", page: "loot", expect: ["[href='#/loot/{raid}/{boss}']"] },
  { route: "#/loot/{raid}", page: "loot", expect: ["[href='#/loot/{raid}/{boss}']"] },
  { route: "#/loot/{raid}/{boss}", page: "boss", expect: ["[href='#/item/{drop}']", "[href^='#/character/']"] },
  { route: "#/loot/nope/nope", page: "boss", expect: ["[data-empty] a"] },
  { route: "#/item/{drop}", page: "item", expect: ["[href^='#/character/']", "[href='#/loot/{raid}/{boss}']"] },
  { route: "#/item/{token}", page: "item", expect: ["[data-pieces] [href^='#/item/']"] },
  { route: "#/item/{noRange}", page: "item", expect: [".tooltip"] },
  { route: "#/item/1", page: "item", expect: ["[data-empty] a"] },
  { route: "#/bis", page: "bis", expect: ["[href='#/bis/warrior-protection']"] },
  { route: "#/bis/warrior-protection", page: "bis-spec", expect: ["[data-list='0']"], click: "[data-pick='1']", expectAfter: ["[data-list='1']"] },
  { route: "#/bis/nope", page: "bis-spec", expect: ["[data-empty] a"] },
  // The address of a page of the parse site that was here in December
  { route: "#/consumables", page: "home", expect: [] },
];

/** Real ids and names for the {blanks}. */
async function known() {
  const read = async (file) => (await fetch(new URL(`data/${file}`, BASE))).json();
  const [roster, loot, demand, items] = await Promise.all(["roster.json", "loot.json", "demand.json", "items.json"].map(read));
  const raid = loot[0];
  const boss = raid.bosses.at(-1);
  const wanted = (e) => demand[e.itemId]?.want.length > 0;
  return {
    raider: roster[0].id, raiderName: roster[0].name, raid: raid.id, boss: boss.id,
    drop: boss.items.find((e) => wanted(e) && !e.tokenFor).itemId,
    // A weapon known by its damage per second only
    noRange: Object.values(items).find((i) => i.weapon && !i.weapon.max).id,
    token: loot.flatMap((r) => r.bosses.flatMap((b) => b.items)).find((e) => e.tokenFor && wanted(e)).itemId,
  };
}

async function main() {
  const names = await known();
  const fill = (v) => (typeof v === "string" ? v.replace(/\{(\w+)\}/g, (_, k) => names[k]) : Array.isArray(v) ? v.map(fill) : v);
  const checks = CHECKS.filter((c) => !ONLY || ONLY.some((word) => c.route.includes(word))).map((c) => Object.fromEntries(Object.entries(c).map(([k, v]) => [k, fill(v)])));

  const browser = await chromium.launch();
  const jobs = LANGS.flatMap((lang) => WIDTHS.map((width) => ({ lang, width })));
  const failures = [];
  const next = jobs.values();
  await Promise.all(
    Array.from({ length: Math.min(PARALLEL, jobs.length) }, async () => {
      for (const { lang, width } of next) {
        const context = await browser.newContext({ viewport: { width, height: 900 } });
        await context.addInitScript((l) => localStorage.setItem("lang", l), lang);
        if (PICTURES) {
          context.on("response", (r) => RENDER.test(r.url()) && (r.ok() ? pictures.loaded++ : pictures.failed.add(new URL(r.url()).pathname)));
        } else {
          await context.route(RENDER, (r) => r.fulfill({ status: 200, contentType: "image/svg+xml", body: "<svg xmlns='http://www.w3.org/2000/svg'/>" }));
        }
        for (const check of checks) {
          for (const why of await visit(context, check, width)) failures.push(`${lang} ${width}px ${check.route}${check.me ? ` (me: ${check.me})` : ""}: ${why}`);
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
  console.log(`PASS: ${runs} page loads (${checks.length} checks × ${WIDTHS.join("/")} px × ${LANGS.join("/")})`);
}

/** Loads one page and returns what is wrong with it. */
async function visit(context, check, width) {
  const problems = [];
  const page = await context.newPage();
  page.on("pageerror", (e) => problems.push(`page error: ${e.message}`));
  page.on("console", (m) => m.type() === "error" && !RENDER.test(m.location().url) && problems.push(`console: ${m.text()}`));
  if (check.me) await page.addInitScript((id) => localStorage.setItem("me", id), check.me);
  else await page.addInitScript(() => localStorage.removeItem("me"));
  // A table for computers and cards for phones can both be in the page: one of them has to be visible
  const need = (sel, why) => page.locator(sel).filter({ visible: true }).first().waitFor({ timeout: WAIT }).catch(() => problems.push(why));
  try {
    await page.goto(new URL(check.route, BASE).href);
    await page.waitForSelector(`[data-page="${check.page}"]`, { timeout: WAIT });
    for (const sel of check.expect) await need(sel, `missing ${sel}`);
    if (check.click) await page.click(check.click, { timeout: WAIT }).catch(() => problems.push(`cannot click ${check.click}`));
    for (const keys of check.keys ?? []) await page.keyboard.type(keys);
    for (const sel of check.expectAfter ?? []) await need(sel, `then missing ${sel}`);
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
  const bottom = document.querySelector("nav[data-nav=bottom]");
  const side = document.querySelector("[data-nav=side]");
  if (visible(side) !== desktop) out.push(desktop ? "sidebar not visible" : "sidebar visible on a small screen");
  if (visible(bottom) === desktop) out.push(desktop ? "bottom menu visible on a large screen" : "bottom menu not visible");
  if (visible(bottom) && bottom.scrollWidth > bottom.clientWidth) out.push("bottom menu overflows");
  const covered = [...document.querySelectorAll("a > .item-icon")].filter((icon) => {
    const text = icon.parentElement.nextElementSibling;
    return visible(icon) && visible(text) && text.getBoundingClientRect().left < icon.getBoundingClientRect().right;
  });
  if (covered.length) out.push(`${covered.length} icon(s) under the text beside them`);
  if (document.querySelectorAll("h1").length !== 1) out.push("not exactly one main title");
  if (!desktop) {
    const small = [...document.querySelectorAll("button, select, input")].filter((el) => visible(el) && el.getBoundingClientRect().height < 40);
    if (small.length) out.push(`${small.length} button(s) too small for a finger, first: ${small[0].tagName.toLowerCase()} "${small[0].className}"`);
  }
  return out;
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
