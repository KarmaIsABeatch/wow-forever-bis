// Temporary: pictures of the built site with Blizzard's real icons (removed before the merge)
const { chromium } = require("playwright");
const fs = require("fs");
const roster = JSON.parse(fs.readFileSync("web/public/data/roster.json"));
const tank = roster.filter((r) => r.specKey === "paladin-protection").sort((a, b) => b.bisWorn - a.bisWorn)[0];
const D = { width: 1440, height: 1000 };
const M = { width: 390, height: 844 };
const SHOTS = [
  ["d-home", "en", D, "#/"],
  ["d-home-me", "en", { width: 1440, height: 1500 }, "#/", tank.id],
  ["d-raiders", "en", D, "#/raiders"],
  ["d-character", "en", { width: 1440, height: 1180 }, `#/character/${tank.id}?slot=waist`],
  ["d-boss", "en", D, "#/loot/hyjal-summit/kathris-the-haunted"],
  ["d-loot", "en", D, "#/loot"],
  ["d-item", "en", D, "#/item/278229"],
  ["d-bis", "en", D, "#/bis"],
  ["d-bis-spec", "en", D, "#/bis/paladin-protection"],
  ["m-home", "fr", M, "#/", tank.id],
  ["m-character", "fr", M, `#/character/${tank.id}`],
  ["m-slot", "fr", { width: 390, height: 1400 }, `#/character/${tank.id}?slot=waist`],
  ["m-boss", "fr", M, "#/loot/hyjal-summit/kathris-the-haunted"],
  ["m-bis", "fr", M, "#/bis/paladin-protection"],
];
(async () => {
  fs.mkdirSync("shots-temp", { recursive: true });
  const browser = await chromium.launch();
  for (const [name, lang, viewport, route, me] of SHOTS) {
    const context = await browser.newContext({ viewport, deviceScaleFactor: 2 });
    await context.addInitScript(([l, m]) => { localStorage.setItem("lang", l); if (m) localStorage.setItem("me", String(m)); }, [lang, me]);
    const page = await context.newPage();
    await page.goto("http://localhost:4173/" + route);
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(600);
    await page.screenshot({ path: `shots-temp/${name}.jpg`, type: "jpeg", quality: 88 });
    await context.close();
  }
  await browser.close();
})();
