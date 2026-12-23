# Refresh the BiS lists

For Claude. A scheduled task runs this every day: the owner asked for it on 22 December 2026 ("Refresh every day for the bis list"), and wants nothing to do by hand. So lists that changed go online without asking. Only `config/bis/`, `config/item-sources.json` and `config/loot.json` may change this way, nothing else.

## 1. Which guides changed?

Our copies, one line per page, with the date of the guide we copied:

```
grep -h '"url"\|"updated"' config/bis/[a-z]*.json | paste - - | sort -u
```

Read the pages in groups of nine: one `WebFetch` per page, the group in one message. With all 27 in one message most are refused; read a refused page again, alone. **Put `?day=` and today's date after each address** (`...-best-in-slot?day=2026-12-23`): without it the answer is often a stored copy from days ago, older than ours. The prompt, with our date in it:

> First line: the "Last Updated" date at the top of the page, then the date of the newest entry of the changelog at the bottom ("no changelog" if there is none, "end not read" if the end of the page was not given to you). If no date you can see there is after OUR DATE, stop there. Otherwise copy every table row of the RAID best in slot lists (e.g. "Full Raid Best in Slot", every variant if there are several; not the pre-raid list), one line per item: list name | slot | item name | item number in the item's link | source. Keep the page's order and leave no row out. When a row has several items, one line for each, first choice first. Leave out enchants, armor kits, shirts and tabards. Write "?" for a number you can't see; never guess one.

**The guide's date is the later of the two.** Some authors only write in the changelog: in December 2026 the Balance and Restoration Druid guides still said 9 November at the top, and 17 December in the changelog. Only a date **after** ours counts.

Where the end was not read, look a second time (groups of nine again). The note under the answer gives the length of the page:

- **Less than 120,000 characters**: same address, with the `offset` from the note. Prompt: `Only the date of the newest entry of the changelog, or "no changelog".`
- **120,000 characters**: `WebFetch` cuts the page there, before its changelog (Feral Druid and Protection Warrior so far). The dates can't tell, so compare the lists. Same address, no `offset`. Prompt: `Only the item numbers (from the items' links) of each RAID best in slot list (e.g. "Full Raid Best in Slot", every variant; not the pre-raid list), one line per list: its name, then the numbers in the page's order. No enchants, armor kits, shirts or tabards. "?" for a number you can't see; never guess one.` Our numbers, one line per list (the order differs, and an enchant or a quest item too many on the page's side means nothing):

```
jq -c 'input_filename, (.slots, .otherLists[]?.slots | [.[][]])' config/bis/druid-feral-*.json config/bis/warrior-protection.json
```

A page that changed according to this second look: read it again with the first prompt, without the sentence that makes it stop.

No page changed: stop here, without writing to anyone.

## 2. Copy what changed

For each page that changed, compare its raid lists with `config/bis/<spec>.json` (the bear and the cat share a page) and change what differs: the numbers under `slots`, the item's English name under `names` (drop the names no list uses any more), and `source.updated`: the guide's date as above, or today's when only the numbers told you. The `_help` line of the file explains the slots.

- The guide's main list is `slots`; its variants go under `otherLists`, named in English and French.
- A list you can't read in full, or a number you aren't sure of: leave that file as it was, date included. The next run tries again.

Then `npm test`. It checks that every slot is filled, that each number is the item the guide names, that the class can wear it, and that we know where it comes from. For an item without a source: a boss's drop goes on that boss in `config/loot.json`, anything else in `config/item-sources.json` (English and French), as the guide says.

## 3. Put it online

Commit, open a pull request to `main` with what changed for each spec, and merge it (squash) when `npm test` passes. The merge publishes the site: look once, about four minutes later, that the "Sync & deploy" run on `main` succeeded.

Tell the owner in two or three lines which specs changed and which pieces came in. Only a date changed and no piece: put it online too, but write nothing. If more than half of the lists changed at once (a new raid, for example), put it online all the same and say so.
