#!/usr/bin/env node
/**
 * Smoke check of the built site in a real browser: every page at phone and desktop widths, in French
 * and English. Fails on script errors, console errors, a page wider than the screen, missing parts,
 * or "NaN" / "undefined" / "null" shown as text.
 *
 *   npm run build && npx vite preview --port 4173 &
 *   node scripts/check-pages.cjs            (WIDTHS=375,768,1280,1440 and BASE_URL can be set)
 *
 * Needs Playwright (preinstalled in Claude's container; elsewhere: npm i -D playwright && npx playwright install chromium).
 */
const { chromium } = require("playwright");

const BASE = process.env.BASE_URL || "http://localhost:4173/";
const WIDTHS = (process.env.WIDTHS || "375,1280").split(",").map(Number);
const LANGS = ["fr", "en"];
/** How long a page or a part of it may take to appear, and how many width/language pairs run side by side. */
const WAIT = 4000;
const PARALLEL = 4;
/** Below this width the menu is the bottom bar; from it, the sidebar. */
const DESKTOP = 1024;

/**
 * route: hash route; {newestNight} and {firstRaider} are filled from data/summary.json.
 * page: expected data-page. expect: selectors that must appear. allow404: a missing data file is expected.
 * click / expectAfterClick: one interaction and what it must show.
 */
const CHECKS = [
  { route: "#/", page: "home", expect: [] },
  { route: "#/raiders", page: "raiders", expect: [] },
  { route: "#/bosses", page: "bosses", expect: [] },
  { route: "#/parses", page: "bosses", expect: [] },
  { route: "#/consumables", page: "consumables", expect: [] },
  { route: "#/nights", page: "nights", expect: [] },
  { route: "#/nights/{newestNight}", page: "night", expect: [] },
  { route: "#/raider/{firstRaider}", page: "raider", expect: [] },
  { route: "#/nights/NOPE", page: "night", expect: ["[role=alert]"], allow404: true },
  { route: "#/raider/nobody", page: "raider", expect: ["[data-empty]"] },
];

async function main() {
  const summary = await (await fetch(new URL("data/summary.json", BASE))).json();
  const fill = (route) =>
    route.replace("{newestNight}", summary.nights[0]?.code ?? "none").replace("{firstRaider}", summary.raiders[0]?.key ?? "none");

  const browser = await chromium.launch();
  const jobs = LANGS.flatMap((lang) => WIDTHS.map((width) => ({ lang, width })));
  const failures = [];
  const next = jobs.values();
  await Promise.all(
    Array.from({ length: Math.min(PARALLEL, jobs.length) }, async () => {
      for (const { lang, width } of next) {
        const context = await browser.newContext({ viewport: { width, height: 900 } });
        await context.addInitScript((l) => localStorage.setItem("lang", l), lang);
        for (const check of CHECKS) {
          const route = fill(check.route);
          for (const why of await visit(context, check, route, width)) failures.push(`${lang} ${width}px ${route}: ${why}`);
        }
        await context.close();
      }
    }),
  );
  await browser.close();

  const runs = jobs.length * CHECKS.length;
  if (failures.length) {
    console.log(`FAIL: ${failures.length} problem(s) in ${runs} page loads`);
    for (const f of failures.sort()) console.log(`- ${f}`);
    process.exit(1);
  }
  console.log(`PASS: ${runs} page loads (${CHECKS.length} routes × ${WIDTHS.join("/")} px × ${LANGS.join("/")})`);
}

/** Loads one page and returns what is wrong with it. */
async function visit(context, check, route, width) {
  const problems = [];
  const page = await context.newPage();
  page.on("pageerror", (e) => problems.push(`page error: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() !== "error") return;
    if (check.allow404 && /Failed to load resource|404/.test(m.text())) return;
    problems.push(`console: ${m.text()}`);
  });
  const need = (sel, why) => page.waitForSelector(sel, { timeout: WAIT }).catch(() => problems.push(why));
  try {
    await page.goto(new URL(route, BASE).href);
    await page.waitForSelector(`[data-page="${check.page}"]`, { timeout: WAIT });
    for (const sel of check.expect) await need(sel, `missing ${sel}`);
    if (check.click) {
      await page.click(check.click, { timeout: WAIT }).catch(() => problems.push(`cannot click ${check.click}`));
      for (const sel of check.expectAfterClick ?? []) await need(sel, `after click, missing ${sel}`);
    }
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
  const bad = document.body.innerText.match(/\b(NaN|undefined|null)\b/);
  if (bad) out.push(`shows "${bad[0]}"`);
  const bottom = document.querySelector("nav[data-nav=bottom]");
  const side = document.querySelector("[data-nav=side]");
  if (visible(side) !== desktop) out.push(desktop ? "sidebar not visible" : "sidebar visible on a small screen");
  if (visible(bottom) === desktop) out.push(desktop ? "bottom menu visible on a large screen" : "bottom menu not visible");
  if (visible(bottom) && bottom.scrollWidth > bottom.clientWidth) out.push("bottom menu overflows");
  return out;
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
