# Minuit – the guild's gear site (WoW Forever)

**https://karmaisabeatch.github.io/wow-forever-bis/**, in French and English, free, and up to date by itself.

- **Home**: how far the guild is on its way to BiS, the raid as raid frames (fuller bar = better gear, star = BiS pieces worn), your own next pieces, the bosses that give us the most, what is new.
- **Raiders**: every level 60 member with item level, BiS pieces worn and next pieces.
- **Character**: the gear slot by slot, the BiS piece still missing and where it drops, what the best players of the spec wear, the bosses worth the trip.
- **Loot**: each boss, its items, and who gains the most from them. For the officer who gives the loot.
- **Items**: stats, where it comes from, the full ranking of who should get it, who wears it already.
- **BiS lists**: the Icy Veins list of all 28 specs, and who in the guild has which piece.
- **Search** (`/` on a keyboard): any raider, item, boss or spec, in French or English.

Gear comes from Blizzard's official API every 3 hours. A character changes there **after they log out**.

> Fan site, not affiliated with Blizzard Entertainment.

---

## 1. Everyday use

### Refresh now
**Actions** tab → **Sync & deploy** → **Run workflow** → green **Run workflow** button. It takes about 3 minutes. Otherwise it runs by itself every 3 hours.

### Change a setting (no software needed)
1. Open the `config` folder and click the file.
2. Click the **pencil icon** (Edit) at the top right.
3. Make your change. Keep the quotes, commas and brackets exactly as they are.
4. **Commit changes…** → **Commit changes**. The site rebuilds within a few minutes.

If the run in the **Actions** tab turns red, a comma or bracket is missing: the message names the file and the line, and <https://jsonlint.com> finds it too. The site keeps showing the last good version meanwhile.

A green run can still have something to tell you: open it and look for the yellow **To check** notes (a slot name that doesn't exist, a drop nobody describes, a raider in the gear of another spec...).

---

## 2. The settings files

All in the `config` folder. Each has a `_help` line that explains it.

### `guild.json`: who is a raider
| Setting | What it does |
|---|---|
| `raiderRanks` | Guild rank numbers that count as raiders (`0` = Guild Master). Today: all of them. |
| `minLevel` | Characters below this level are left out (60). |
| `extraRaiders` | Characters to add by hand, as `"name-surname"` in lowercase, accents kept: `["thrall-exemple"]` |
| `excludeRaiders` | Characters to leave out (alts, retired raiders), same format. |
| `specOverrides` | Pin someone to one spec, whatever they wear or play that day: `{ "thrall-exemple": "shaman-restoration" }` |

Spec names are the file names in `config/bis` (`warrior-protection`, `druid-feral-tank` for bears, `druid-feral-dps` for cats...). The site reads the spec from the talents; for feral druids the gear decides between bear and cat.

**Dual specialization**: the site knows both specs of a raider and follows the one they log out in. If they log out in the gear of one spec and the talents of the other (healing gear with Enhancement talents, for example), the gear decides. The character page shows the other spec too. To always count someone as the spec they raid with, pin it in `specOverrides`.

### `bis/<spec>.json`: the BiS lists
One file per spec, copied from the **Icy Veins** WoW Forever guides (`source` has the page and its date). These items are the spec's BiS on the whole site, whatever their armor type.

**Claude re-reads the guides every day** (a scheduled task in the owner's Claude project, described in `docs/bis-refresh.md`) and updates the lists that changed. Icy Veins has no API, so the site can't do it alone. By hand: open the guide's *Gear and Best in Slot* page, take the number in each item's link, put it in the right slot with its name under `names`, and update `source.updated`.

`otherLists` holds the guide's other raid lists (threat, survivability...). They show on the BiS page only.

### `loot.json`: what the bosses drop
Boss loot comes from the **AtlasLoot Forever Edition** addon (`loot-atlasloot.json`, don't edit that one). `loot.json` corrects and completes it:
- rename a raid or a boss: `{ "id": "hyjal-summit", "name": { "en": "Hyjal Summit", "fr": "Sommet d'Hyjal" } }`
- add an item to a boss: `{ "id": "onyxia", "items": [12345] }`, and hide a wrong one: `"removeItems": [12345]`. If the site doesn't know the item yet, also describe it under `items` at the end of the file: `"12345": { "name": "Its English name", "slot": "Head, Plate" }`.
- `tokens`: which pieces each class gets for a tier token.

### `item-sources.json`: items that no boss drops
Where dungeon, crafted, reputation or PvP items come from: `"18510": { "type": "dungeon", "note": "Dire Maul" }`.

### `stat-weights.json`: how much a stat is worth for a spec
Used to compute the gains in percent, to rank raiders who don't have the item on their BiS list, and to fill slots a list leaves open. The numbers follow each guide's stat order (`source`, `priority`).
- Item score = sum of stat × weight. **Gain** = how much better the raider's whole gear gets, in percent. Set bonuses and special effects are not counted, unless you add points in `item-bonus.json`.
- Units: 1 = one attack power (physical), one spell damage (casters), one healing power (healers), one stamina (tanks). 10 points of hit, crit, haste, expertise, dodge or parry rating = 1%.
- `caps`: past the cap, a stat only counts for `after` × its weight. `"HIT": { "cap": 8, "after": 0.35 }`.
- `talentWeights`: weights that change with a talent. `shield: true`: a tank who keeps a shield.

### `item-bonus.json`: procs, "Use:" effects, set bonuses
Extra points for one item: `"272439": { "all": 15 }`, or per spec `{ "shaman-restoration": 25 }`.

### Texts of the site
`i18n/fr.json` and `i18n/en.json`: the same keys in both. `{n}` is replaced by a number; a key ending in `_one` is the singular.

---

## 3. New loot and item stats: the in-game export
Blizzard's web API doesn't know the new raid items. Their stats come from the gear our raiders wear, and from a small addon that reads them in game together with AtlasLoot's boss lists. Without it the site still works, but items nobody wears yet say "stats not known yet".

**The spell power of weapons only comes from the addon**: Blizzard leaves it out, even for the weapons our raiders wear. Until an export has it, casters and healers see "gain unknown" for weapons.

**Automatic, for the officer who owns this repository (once):** download [MinuitBisUploader.zip](https://karmaisabeatch.github.io/wow-forever-bis/MinuitBisUploader.zip), unzip it, double-click `Install.bat`, follow its 4 steps. It installs the addon too. From then on, a few minutes after you log out of WoW, the site gets what is new. No window, no admin rights.
- Keep **AtlasLoot Forever Edition** installed and up to date (the CurseForge app does it).
- The GitHub key it asks for can only write to this repository, and Windows keeps it encrypted for your user only. It expires after a year: GitHub e-mails you, then make a new one and run `Install.bat` again.
- Log: `%LOCALAPPDATA%\MinuitBisUploader\log.txt`. Remove it with `Uninstall.bat`.

**By hand:** install the [addon](https://karmaisabeatch.github.io/wow-forever-bis/MinuitBisExport.zip) in `World of Warcraft\_forever_\Interface\AddOns`, log in, wait for *Raid item data updated* in the chat, log out. Then on GitHub: `imports` folder → **Add file** → **Upload files** → drop `WTF\Account\<YOUR ACCOUNT>\SavedVariables\MinuitBisExport.lua` → **Commit changes**.

The file holds no character, account or realm name.

---

## 4. When something looks wrong
| Problem | What to do |
|---|---|
| A raider is missing | They must be level 60 and have logged out once since. Then check `raiderRanks` and `excludeRaiders`, or add them to `extraRaiders`. |
| "Gear last seen 3 days ago" on a character | Blizzard didn't answer for this character (some EU characters give errors). The last known gear is shown; it usually fixes itself. |
| Old gear | The player has to log out, then wait for the next refresh or start one. |
| Wrong spec | They last logged out in their other spec: it changes back when they do. To pin one, `specOverrides` in `guild.json`. |
| "Stats not known yet" | Nobody in the guild wears it and the export doesn't have it: send a fresh export (section 3). |
| "Gain unknown" on a weapon | Its spell power, or that of the weapon it replaces, isn't known: send a fresh export (section 3). |
| "The gear is for another spec than the talents" | They respecced, or have no second spec that matches the gear. If they really play the other spec, set it in `specOverrides`. |
| The run says the roster has only some of our raiders | Blizzard sent half a guild: nothing was changed, the next run tries again. If many people really left, delete `data/raiders.json` and run again. |
| A boss or an item is missing | Update AtlasLoot, log in, log out. Or add it in `loot.json`. |
| A BiS list is out of date | The guides are re-read every day; `source.updated` in the file says which version we have. To change one by hand: section 2, `bis/<spec>.json`. |
| The Actions run is red | Click it, then the red step. "Missing BLIZZARD_CLIENT_ID" = the secrets are gone (section 5). A JSON error = a typo in a settings file. |

---

## 5. Setup (already done, for whoever starts again)
1. **Blizzard key**: <https://develop.battle.net/access/clients> → **Create Client** (any name, no redirect URL).
2. **Warcraft Logs key** (optional, for "worn by the best players"): Forever site → your profile → **Web API** → new client, and tick **Use New Limits**.
3. In the repository: **Settings** → **Secrets and variables** → **Actions** → **New repository secret**, four times: `BLIZZARD_CLIENT_ID`, `BLIZZARD_CLIENT_SECRET`, `WCL_CLIENT_ID`, `WCL_CLIENT_SECRET`. Never paste them anywhere else.
4. The repository must be public (free hosting), and **Settings** → **Pages** → **Source** = **GitHub Actions**.
5. **Actions** → **Sync & deploy** → **Run workflow**.

## 6. The parse site
From 18 to 22 December 2026 this address showed raid parses and consumables. It is kept in the history: commit `623d8c4` (what was online) and `46f027d` (a redesign, not finished).

---

## For developers
- `npm run dev`: the site on <http://localhost:5173>, with the committed data.
- `npm run rebuild`: compute the site's data again from what is cached in `data/`, without any API (after a change in `config/`).
- `npm run sync`: read everything again (needs a `.env`, see `.env.example`).
- `npm test`, `npm run typecheck`, `npm run build`, then `npm run check-pages` (every page in a real browser).
- `npm run import-atlasloot -- <unzipped AtlasLoot_Forever_Edition folder>`: regenerate `config/loot-atlasloot.json` and the addon's own list.
- `npm run bis-ids`: write the BiS items into the addon (the workflow does it before zipping).
- API facts and code layout: `CLAUDE.md`. Design: `docs/superpowers/specs/2026-12-22-bis-site-redesign-design.md`.

## Licence and credits
GPL-2.0-or-later (see `LICENSE`), because the boss loot comes from [AtlasLoot Forever Edition](https://www.curseforge.com/wow/addons/atlasloot-forever-edition) by Freezz (GPLv2); its credits are in `docs/ATLASLOOT-CREDITS.txt`. BiS lists: [Icy Veins](https://www.icy-veins.com/wow-forever/). Gear of top players: [Warcraft Logs](https://forever.warcraftlogs.com/). Item data and icons © Blizzard Entertainment, via the official API.
