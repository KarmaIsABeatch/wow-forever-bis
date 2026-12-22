import { test } from "node:test";
import assert from "node:assert/strict";
import { averageLevel, raidGroups } from "../shared/raid.js";
import type { Role } from "../shared/types.js";

const raider = (id: number, role: Role, ilvl: number | null) => ({ id, role, ilvl });

test("raid frames stand in groups, tanks first, the best gear first in each", () => {
  const groups = raidGroups([raider(1, "dps", 60), raider(2, "healer", 58), raider(3, "tank", 62), raider(4, "dps", 64), raider(5, "tank", 65)]);
  assert.deepEqual(groups.map((g) => [g.role, g.raiders.map((r) => r.raider.id)]), [["tank", [5, 3]], ["healer", [2]], ["dps", [4, 1]]]);
});

test("a role nobody plays has no group", () => {
  assert.deepEqual(raidGroups([raider(1, "healer", 60)]).map((g) => g.role), ["healer"]);
  assert.deepEqual(raidGroups([]), []);
});

test("the bar is full for the best gear of the guild and never empty for the lowest", () => {
  const shares = raidGroups([raider(1, "dps", 70), raider(2, "dps", 60), raider(3, "dps", 50)]).flatMap((g) => g.raiders.map((r) => r.share));
  assert.deepEqual(shares, [1, 0.625, 0.25]);
  assert.deepEqual(raidGroups([raider(1, "dps", 61), raider(2, "tank", 61)]).flatMap((g) => g.raiders.map((r) => r.share)), [1, 1], "all alike: all full");
});

test("a raider whose gear couldn't be read comes last, with an empty bar", () => {
  const [group] = raidGroups([raider(1, "dps", null), raider(2, "dps", 50), raider(3, "dps", 70)]);
  assert.deepEqual(group.raiders.map((r) => [r.raider.id, r.share]), [[3, 1], [2, 0.25], [1, 0]]);
});

test("the average leaves out the raiders without a level", () => {
  assert.equal(averageLevel([raider(1, "dps", 60), raider(2, "tank", 63), raider(3, "dps", null)]), 61.5);
  assert.equal(averageLevel([raider(1, "dps", null)]), null);
});
