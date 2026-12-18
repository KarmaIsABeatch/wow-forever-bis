# Minuit – raid gear & BiS website (WoW Forever)

A free website for our raid team, in **French and English**. It shows:

- **Roster**: each raider's spec, item level, BiS completion % and top 3 upgrades.
- **Character**: equipped gear next to the best-in-slot (the Icy Veins list when the spec has one), plus a ranked wishlist.
- **Loot**: for every raid boss and item, which raiders gain the most (for the loot master).

Gear comes from Blizzard's official API and refreshes by itself every 3 hours. Everything runs on free GitHub services.

> Fan site, not affiliated with Blizzard Entertainment.

---

## 1. One-time setup

You only do this once. Everything happens on the GitHub website; nothing needs installing.

### 1.1 Create the Blizzard API client
1. Go to <https://develop.battle.net/access/clients> and log in with your Battle.net account.
2. Click **Create Client**. Give it any name (e.g. "Minuit website"). Leave **Redirect URLs** empty. Tick that you agree to the terms. Click **Save**.
3. Keep the page open: you need the **Client ID** and **Client Secret** in the next step. Never share them or paste them anywhere else.

### 1.2 Add the two secrets to GitHub
1. Open the repository → **Settings** → **Secrets and variables** → **Actions**.
2. Click **New repository secret**. Name: `BLIZZARD_CLIENT_ID`. Secret: paste the Client ID. Click **Add secret**.
3. Again: Name `BLIZZARD_CLIENT_SECRET`, paste the Client Secret, **Add secret**.

### 1.3 Make the repository public
GitHub Pages hosting is free only for public repositories. Your secrets stay hidden.
1. **Settings** → **General** → scroll to the bottom (**Danger Zone**) → **Change visibility** → **Make public** → confirm.

### 1.4 Turn on GitHub Pages
1. **Settings** → **Pages**.
2. Under **Build and deployment** → **Source**, choose **GitHub Actions**.

### 1.5 Publish the site for the first time
1. Open the **Actions** tab → click **Sync & deploy** on the left → **Run workflow** → green **Run workflow** button.
2. Wait 2–3 minutes until it shows a green tick.
3. Your site is at **https://karmaisabeatch.github.io/wow-forever-bis/** (also shown in **Settings → Pages**).

---

## 2. Everyday use

### Force a refresh now
**Actions** → **Sync & deploy** → **Run workflow** → **Run workflow**. Otherwise it runs by itself every 3 hours.

> A character's gear only updates in Blizzard's data **after they log out**. Characters show up only from level 10.

### Edit a settings file (no software needed)
1. In the repository, open the `config` folder and click the file.
2. Click the **pencil icon** (Edit) at the top right of the file.
3. Make your change. Keep the quotes, commas and brackets exactly as they are.
4. Click **Commit changes…** → **Commit changes**.
5. The site rebuilds by itself within a few minutes. If you broke the file format, the run in the **Actions** tab turns red: open the file again and fix the comma/bracket.

Tip: paste the file into <https://jsonlint.com> to check it before committing.

---

## 3. The settings files

All files are in the `config` folder. Each has a `_help` line explaining it.

### `guild.json`: who is a raider
| Setting | What it does |
|---|---|
| `raiderRanks` | Guild rank numbers that count as raiders. `0` is the Guild Master, `1` the next rank down, etc. Example: `[0, 1, 2, 3, 4]` |
| `minLevel` | Ignore characters below this level (default 60). |
| `extraRaiders` | Add characters by hand, as `"name-surname"` in lowercase with accents: `["thrall-exemple"]` |
| `excludeRaiders` | Remove characters (alts, retired raiders), same format. |
| `specOverrides` | Force a spec when the guess from talents is wrong: `{ "thrall-exemple": "shaman-restoration" }` |

Spec names you can use are the keys in `stat-weights.json` (e.g. `warrior-protection`, `druid-feral-tank`, `druid-feral-dps`, `priest-holy`). Feral druids are split into bear (`druid-feral-tank`) and cat (`druid-feral-dps`): the site picks one from the gear (defense, dodge and bonus armor mean bear), and `specOverrides` fixes it when it guesses wrong.

### `stat-weights.json`: how much each stat is worth per spec
- Item score = sum of (stat × weight). Bigger weight = the stat matters more.
- The values follow each spec's current WoW Forever guide (Method.gg, and Icy Veins for Discipline Priest and Restoration Shaman). Each spec says which guide (`source`, with its date) and the guide's stat order (`priority`). When a guide changes, adjust the weights to the new order and update `source.updated`.
- Units: physical specs count in attack power, casters in spell damage, healers in healing power, tanks in stamina. Ratings: 10 hit / crit / haste / expertise / dodge / parry rating = 1%.
- Stat names: `STRENGTH`, `AGILITY`, `STAMINA`, `INTELLECT`, `SPIRIT`, `ATTACK_POWER`, `RANGED_ATTACK_POWER`, `SPELL_POWER` (damage and healing), `SPELL_DAMAGE_DONE`, `SPELL_HEALING_DONE`, `MANA_REGENERATION` (mp5), `HIT_RATING`, `CRIT_RATING`, `HASTE_RATING`, `EXPERTISE_RATING`, `DEFENSE_SKILL_RATING`, `DODGE_RATING`, `PARRY_RATING`, `BLOCK_RATING`, `BLOCK_VALUE`, `SPELL_PENETRATION`, `SPELL_DAMAGE_FIRE` (and `_FROST`, `_SHADOW`, `_ARCANE`, `_NATURE`, `_HOLY`), `ARMOR` (the item's armor value, tanks), `EXTRA_ARMOR`, `WEAPON_DPS`, `OFFHAND_DPS` (weapon in the off hand), `RANGED_DPS`.
- `caps`: hit, expertise and defense stop being worth much past a cap. `"HIT": { "cap": 8, "after": 0.35 }` means hit counts fully up to 8% from gear (+ talents), then 35% of its weight. The character page shows where each raider stands. Casters have `"spell": true`: talents that raise spell hit count for them, while melee and ranged specs ignore those (Maelstrom Weapon, Divine Precision...).
- `talentWeights`: weights that change with a talent, e.g. hunters with **Careful Aim** value Intellect like Agility.
- `shield: true`: a tank who keeps a one-hand weapon and a shield.
- Armor pieces in upgrades and score-based BiS are always the class's own armor type (plate for warriors and paladins, mail for hunters and shamans, leather for rogues and druids). Items of the spec's Icy Veins list are always allowed.
- After each sync, `web/public/data/meta.json` lists stats seen on items that no spec weighs yet (`unweightedStats`).

### `bis/<spec>.json`: BiS lists from Icy Veins
Each file holds one spec's raid best-in-slot list from the **Icy Veins** WoW Forever guide (`source` says which page and when it was updated). The site shows these items as the spec's BiS (★ on the character page, with a link to the guide) and puts them first in wishlists and on the loot page, even before Blizzard knows their stats. Slots a list leaves empty, and specs without a file, get the best item by stat score.

Lists today (Icy Veins, 18 Dec 2026): protection and holy paladin, beast mastery and survival hunter, holy and discipline priest, restoration shaman, affliction warlock, assassination rogue, feral druid (cat = `druid-feral-dps`; bear = `druid-feral-tank` with the defensive list, the offensive one is in the same file under `otherLists`). Icy Veins has no raid list yet for the other specs: add a file when it publishes one.

To add or update a list: copy `bis/_example.json` (on GitHub: open it, copy its content, go back to the `bis` folder → **Add file** → **Create new file**), then on the guide's *Gear and Best in Slot* page take the number in each item's link and write it in the right slot, with its name under `names`. When the guide changes, update the IDs and `source.updated`. If an ID doesn't match its name in the game, the sync says so in the Actions log ("Errors").

### `loot.json`: correct the raid loot tables
Boss loot is imported from the **AtlasLoot Forever Edition** addon (file `loot-atlasloot.json`, don't edit it). Corrections go in `loot.json`:
- rename raids/bosses (e.g. French names): `{ "id": "hyjal-summit", "name": { "en": "Hyjal Summit", "fr": "Sommet d'Hyjal" } }`
- add items to a boss: `"bosses": [ { "id": "onyxia", "items": [12345] } ]`
- hide a wrong item: `"bosses": [ { "id": "onyxia", "removeItems": [12345] } ]`

### `item-bonus.json`: procs, Use: effects, set bonuses
Plain stats are scored automatically; special effects aren't. Give an item extra points: `"bonus": { "272439": { "all": 15 } }` or per spec `{ "shaman-restoration": 25 }`.

### `item-sources.json`: dungeon / crafted / reputation items
Lets the wishlist filter non-raid items: `"items": { "18510": { "type": "dungeon", "note": "Dire Maul" } }`.

### Texts of the site
All interface texts are in `i18n/fr.json` and `i18n/en.json` (same keys in both files).

---

## 4. Raid loot and item stats: the in-game export (officers)
Blizzard's web API has none of the new Forever raid items, so their stats come from a small addon that reads them in game. Since version 2 the addon also copies the raid loot lists (bosses, items, tier tokens) from **AtlasLoot Forever Edition**, so new bosses and new loot reach the site without anyone editing files. Version 2.1 also reads every item of the BiS lists (`config/bis`), many of which Blizzard's web API doesn't know.

**Install it once:**
1. Download [MinuitBisExport.zip](https://karmaisabeatch.github.io/wow-forever-bis/MinuitBisExport.zip) (or take the `addon` folder here).
2. Unzip it into `World of Warcraft\_forever_\Interface\AddOns` (you get a `MinuitBisExport` folder; replace the old one if you had version 1).
3. Keep **AtlasLoot Forever Edition** installed and up to date (the CurseForge app does that for you).
4. Restart the game and enable the addon on the character screen.

**Then, every time you play:** the addon runs by itself about 20 seconds after you log in and says *Raid item data updated* in chat (`/bisexport` still runs it by hand). The game writes the file when you log out.

**Send the file to the site.** Two ways:
- **Automatic (recommended, for the officer who owns this repository):** download [MinuitBisUploader.zip](https://karmaisabeatch.github.io/wow-forever-bis/MinuitBisUploader.zip), unzip it, double-click `Install.bat` and follow its 4 steps (it also installs or updates the addon). From then on, a few minutes after you log out of WoW, the file goes to GitHub by itself whenever it holds something new. No window, no admin rights.
  - The GitHub key it asks for can only write to this repository, and Windows stores it encrypted for your Windows user only.
  - Log: `%LOCALAPPDATA%\MinuitBisUploader\log.txt`. Remove it with `Uninstall.bat`.
  - The key expires after a year. GitHub e-mails you before: make a new key and run `Install.bat` again.
- **By hand:** on GitHub, open the `imports` folder → **Add file** → **Upload files** → drop `WTF\Account\<YOUR ACCOUNT>\SavedVariables\MinuitBisExport.lua` → **Commit changes**. Do it when AtlasLoot gets new loot.

Either way the site rebuilds within a few minutes. The file holds no character, account or realm name: the addon keeps only the tooltip lines the site reads.

Gear worn by guild members still wins when both exist, because it comes in French and English. AtlasLoot's names are English, so an export from a French client still gives both names. `web/public/data/meta.json` (`addonExport`) says when the last export was made and where the loot lists came from.

## 5. When the AtlasLoot addon gets an update
Nothing to edit: log in once with the updated AtlasLoot and send the new export (section 4). The loot lists travel inside it.

If the export has no loot lists (addon version 1, or AtlasLoot not installed), the site uses `config/loot-atlasloot.json` instead. A developer (or Claude) can regenerate that file with:

```
npm run import-atlasloot -- <path to the unzipped AtlasLoot_Forever_Edition folder>
```

which also refreshes the addon's built-in list (`addon/MinuitBisExport/ItemIDs.lua`). Officers can always fix the lists in `loot.json`.

---

## 6. Troubleshooting
| Problem | What to do |
|---|---|
| A raider is missing | Check their guild rank is in `raiderRanks`, they're level 60, and they logged out at least once since. Or add them to `extraRaiders`. |
| "Outdated" badge on a character | Blizzard didn't answer for this character on the last refresh (some EU characters return errors). The site shows the last good data; it usually fixes itself. |
| Gear is old | The player must log out for Blizzard to update it, then wait for the next refresh (or force one). |
| An item shows as `#12345` or "stats unknown" | Blizzard's item API doesn't know it. For raid items and items of the BiS lists, send a fresh in-game export (section 4, addon 2.1 or later). Otherwise add it to `manualItems` in `item-bonus.json` (see its `_help`). |
| A new boss or raid item is missing | Update AtlasLoot Forever Edition, log in once, log out, then send the export (section 4). Or add it by hand in `loot.json`. |
| The Actions run is red | Click it, then the red step, to read the error. "Missing BLIZZARD_CLIENT_ID" = secrets not set (section 1.2). A JSON error = a typo in a config file. |

## 7. Custom domain (later)
**Settings → Pages → Custom domain**, then follow GitHub's instructions for your domain provider.

---

## For developers
- `npm run sync` – fetch from Blizzard, write `web/public/data/*.json` (needs a `.env` or env vars; see `.env.example`)
- `npm run dev` – local website on <http://localhost:5173>
- `npm run spike` – raw API test into `samples/`
- `npm run bis-ids` – write the BiS list items into the addon (`addon/MinuitBisExport/BisIDs.lua`; the deploy workflow does it before zipping the addon)
- `npm run typecheck`, `npm run build`
- All Blizzard calls live in `sync/blizzard.ts`. API facts: `CLAUDE.md`. Brief: `docs/BRIEF.md`.

## Licence and credits
GPL-2.0-or-later (see `LICENSE`), because the raid loot tables come from [AtlasLoot Forever Edition](https://www.curseforge.com/wow/addons/atlasloot-forever-edition) by Freezz (GPLv2); its credits are in `docs/ATLASLOOT-CREDITS.txt`. Item data and icons © Blizzard Entertainment, via the official API. BiS lists from the [Icy Veins](https://www.icy-veins.com/wow-forever/) WoW Forever guides, linked on each character page.
