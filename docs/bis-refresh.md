# Refresh the BiS lists

For Claude. A scheduled task runs this every day: the owner asked for it on 22 December 2026 ("Refresh every day for the bis list"), and wants nothing to do by hand. So lists that changed go online without asking. Only `config/bis/`, `config/item-sources.json` and `config/loot.json` may change this way, nothing else.

## 1. Which guides changed?

Our copies, one line per page, with the date of the guide we copied:

```
grep -h '"url"\|"updated"' config/bis/[a-z]*.json | paste - - | sort -u
```

Read all the pages in one go: one `WebFetch` per page, all in the same message. **Put `?day=` and today's date after each address** (`...-best-in-slot?day=2026-12-23`): without it the answer is often a stored copy from days ago, older than ours. The prompt, with our date in it:

> First line: the "Last Updated" date at the top of the page. If that date is not after OUR DATE, stop there. Otherwise copy every table row of the RAID best in slot lists (e.g. "Full Raid Best in Slot", every variant if there are several; not the pre-raid list), one line per item: list name | slot | item name | item number in the item's link | source. Keep the page's order and leave no row out. When a row has several items, one line for each, first choice first. Leave out enchants, armor kits, shirts and tabards. Write "?" for a number you can't see; never guess one.

Only a date **after** ours counts. A note that the end of a long page was not read doesn't matter: the raid lists come first.

No page is newer: stop here, without writing to anyone.

## 2. Copy what changed

For each newer page, compare its raid lists with `config/bis/<spec>.json` (the bear and the cat share a page) and change what differs: the numbers under `slots`, the item's English name under `names` (drop the names no list uses any more), and `source.updated`. The `_help` line of the file explains the slots.

- The guide's main list is `slots`; its variants go under `otherLists`, named in English and French.
- A list you can't read in full, or a number you aren't sure of: leave that file as it was, date included. The next run tries again.

Then `npm test`. It checks that every slot is filled, that each number is the item the guide names, that the class can wear it, and that we know where it comes from. For an item without a source: a boss's drop goes on that boss in `config/loot.json`, anything else in `config/item-sources.json` (English and French), as the guide says.

## 3. Put it online

Commit, open a pull request to `main` with what changed for each spec, and merge it (squash) when `npm test` passes. The merge publishes the site: look once, about four minutes later, that the "Sync & deploy" run on `main` succeeded.

Tell the owner in two or three lines which specs changed and which pieces came in. If more than half of the lists changed at once (a new raid, for example), put it online all the same and say so.
