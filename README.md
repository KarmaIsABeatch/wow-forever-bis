# Minuit – raid parses & consumables (WoW Forever)

A free website for our raid team, in **French and English**, built from the guild's reports on [Warcraft Logs](https://forever.warcraftlogs.com/guild/eu/normal/minuit). It shows:

- **Overview**: every raider ranked by their parses, with their trend from one raid week to the next, consumables, attendance and deaths.
- **Parses**: each raider's best, median or last parse on every boss, in Warcraft Logs colours.
- **Consumables**: who had a flask or an elixir, food and a weapon oil or stone on boss pulls, plus potions, runes and other extras.
- **Raid nights**: each night's pulls, everyone's parse on every kill, consumables and deaths.
- **Raider page**: progress week by week, parses per boss, raid nights and the consumables they used.

New logs are read by themselves every 3 hours. Everything runs on free GitHub services.

> Fan site, not affiliated with Blizzard Entertainment or Warcraft Logs.

---

## 1. One-time setup (already done for Minuit)

Everything happens on websites; nothing needs installing.

### 1.1 Create the Warcraft Logs API client
1. Log in on <https://forever.warcraftlogs.com>, then open <https://forever.warcraftlogs.com/api/clients/> and click **Create Client**.
2. Name: anything (e.g. "Minuit website"). Redirect URL: the site's address. Leave **Public Client** unticked. Save.
3. Keep the page open: you need the **Client ID** and **Client Secret** in step 1.3.
4. In your Warcraft Logs **Forever** profile settings, **Web API** section, turn on **Use New Limits**. Without it, Warcraft Logs refuses every request.

### 1.2 Create the Blizzard API client
Only used to know who is in the guild, so that pugs are left out.
1. Go to <https://develop.battle.net/access/clients> and log in with your Battle.net account.
2. Click **Create Client**. Any name, **Redirect URLs** empty, tick that you agree to the terms, **Save**.

### 1.3 Add the four secrets to GitHub
Repository → **Settings** → **Secrets and variables** → **Actions** → **New repository secret**, four times:

| Name | Value |
|---|---|
| `WCL_CLIENT_ID` | Warcraft Logs Client ID |
| `WCL_CLIENT_SECRET` | Warcraft Logs Client Secret |
| `BLIZZARD_CLIENT_ID` | Blizzard Client ID |
| `BLIZZARD_CLIENT_SECRET` | Blizzard Client Secret |

Never paste these anywhere else.

### 1.4 Make the repository public and turn on GitHub Pages
1. **Settings** → **General** → **Danger Zone** → **Change visibility** → **Make public** (Pages is free only for public repositories; the secrets stay hidden).
2. **Settings** → **Pages** → **Build and deployment** → **Source**: **GitHub Actions**.

### 1.5 Publish the site
1. **Actions** tab → **Sync & deploy** on the left → **Run workflow** → green **Run workflow** button.
2. Wait 2–3 minutes for the green tick.
3. The site is at **https://karmaisabeatch.github.io/wow-forever-bis/**.

---

## 2. Everyday use

### Logging raids
Log and upload as usual, to the **Minuit** guild on Warcraft Logs Forever (EU), as **public** reports: private reports can't be read. The next run (within 3 hours) adds the night to the site.

Warcraft Logs ranks the fights some time after the upload, so parses can show up a few hours after the rest of the night. The site re-reads the parses of the last 7 days once a day.

### Force a refresh now
**Actions** → **Sync & deploy** → **Run workflow** → **Run workflow**.

### Edit a settings file (no software needed)
1. In the repository, open the `config` folder and click the file.
2. Click the **pencil icon** (Edit) at the top right.
3. Make your change. Keep the quotes, commas and brackets exactly as they are.
4. Click **Commit changes…** → **Commit changes**.
5. The site rebuilds by itself within a few minutes. If the run in the **Actions** tab turns red, the file has a typo: open it again and fix the comma or bracket.

Tip: paste the file into <https://jsonlint.com> to check it before committing.

---

## 3. The settings files

All files are in the `config` folder. Each has a `_help` line explaining it.

### `guild.json`: which logs, which players
- `warcraftLogs`: the guild's page on Warcraft Logs.
- `since`: the first day of logs to read (`YYYY-MM-DD`). `keepWeeks`: how many weeks of raids the site keeps (26 = about six months).
- `blizzardGuildSlug`: the guild's name in Blizzard's API (`minuit`).
- `membersOnly`: `true` shows guild members only (pugs are left out).
- `include` / `exclude`: players to add or hide by hand, written `name-surname` in lowercase without accents, e.g. `"kalyth-valewind"`.

### `consumables.json`: what counts as a consumable
- `required`: what the consumables score checks on every boss pull: `flaskOrElixir`, `food`, `weapon`.
- `pulls`: `includeWipes` counts wipes too; `minSeconds` ignores pulls shorter than that (resets, wipes on the pull).
- `ignore`: buffs that look like consumables but aren't (e.g. the XP food buff).
- One group per kind (`flask`, `elixir`, `food`, `potion`, `rune`, `explosive`, `buff`), each with `ids` (spell id → name shown on the site) and `match` (name patterns that catch the rest). `weapon` lists weapon enchant ids (oils, stones).
- A spell id is the number at the end of the buff's Wowhead link, e.g. `wowhead.com/classic/spell=17628`, or in the Warcraft Logs address bar after clicking the buff (`ability=17628`).

### `raids.json`: raid names in French
Warcraft Logs gives English names only. Add a raid here when a new one opens.

### Texts of the site
All interface texts are in `i18n/fr.json` and `i18n/en.json` (same keys in both files).

---

## 4. What the numbers mean

| On the site | Meaning |
|---|---|
| Parse | Warcraft Logs percentile against every player of the same spec on that boss: damage for DPS and tanks, healing for healers. Colours as on Warcraft Logs (grey < 25, green, blue, purple, orange ≥ 95, pink 99, gold 100). |
| Best avg / Median avg | Average over the bosses killed of the best (or median) parse on each boss. Like Warcraft Logs' "Best Perf. Avg". |
| Trend | Change of the average parse between the last two raid weeks. Raid weeks start on Wednesday. |
| Consumables | On every boss pull of 20 seconds or more, wipes included: the share of the required three (flask or elixir, food, weapon) a raider had when the boss was pulled. |
| Potions | Potions (Thistle Tea included) drunk during the pull or just before it. |
| Deaths | Deaths on boss kills; "1st" = first to die on a pull. |
| Nights | Raid nights attended out of the nights in the logs. |

---

## 5. Troubleshooting

| Problem | What to do |
|---|---|
| A raid night is missing | Check it was uploaded to the Minuit guild as a public report, then wait for the next run or force one. Nights before `since` or older than `keepWeeks` are left out. |
| A raider is missing | They must be in the guild on Blizzard's side (characters appear from level 10, after a logout). Or add them to `include` in `guild.json`. |
| A pug shows up | Add them to `exclude` in `guild.json`. |
| A parse shows "–" | Warcraft Logs hasn't ranked that fight yet (it comes a few hours after the upload). |
| A consumable isn't counted | Add its spell id to the right group in `consumables.json`. |
| The Actions run is red | Click it, then the red step, to read the error. "401" from Warcraft Logs = wrong secrets or **Use New Limits** is off (section 1.1). A JSON error = a typo in a config file. |
| "Points" in the run's log | The free Warcraft Logs key allows 1,000 points an hour; reading a full raid night costs about 110. When it runs short, the run stops early and carries on at the next one. |

---

## 6. The old BiS website

Until 18 December 2026 this repository was a gear and BiS website. It was replaced by this one; its code is still in the history (commit `8d9e84e`).

If you installed its tools on a PC:
1. Run **Uninstall.bat** in the `MinuitBisUploader` folder (it removes the scheduled task and the saved token), then delete the folder.
2. Delete the `MinuitBisExport` folder from `World of Warcraft\_forever_\Interface\AddOns`.
3. Optional: delete the uploader's token on GitHub (**Settings** → **Developer settings** → **Personal access tokens** → **Fine-grained tokens**).

---

## 7. Custom domain (later)
**Settings → Pages → Custom domain**, then follow GitHub's instructions for your domain provider.

---

## For developers
- `npm run sync` – read Warcraft Logs (and the Blizzard roster), write `web/public/data/` (needs a `.env` or env vars; see `.env.example`). Reports are cached in `data/reports/`.
- `npm run rebuild` – rebuild the site data from the cache, without any API call.
- `npm run dev` – local website on <http://localhost:5173>
- `npm run wcl-guild-spike` – raw Warcraft Logs API test (workflow "Warcraft Logs spike"); prints shapes and counts, never player names.
- `npm run typecheck`, `npm run build`
- API facts and layout: `CLAUDE.md`.

## Licence and credits
GPL-2.0-or-later (see `LICENSE`). Parses, buffs and deaths from [Warcraft Logs](https://forever.warcraftlogs.com); guild roster from Blizzard's official API. World of Warcraft and Blizzard are trademarks of Blizzard Entertainment, Inc.
