import { test } from "node:test";
import assert from "node:assert/strict";
import { addDay, updateHistory } from "../sync/history.js";
import { daysAgo, NOW, raider } from "./fixtures.js";

test("first sight is the baseline, later pieces get a date", () => {
  const first = updateHistory(null, [raider(1, 1, { head: 10 })], daysAgo(4));
  assert.deepEqual(first, { since: daysAgo(4), gear: { "1": { "10": "" } }, days: [] });
  const second = updateHistory(first, [raider(1, 1, { head: 11, neck: 10 })], NOW);
  assert.deepEqual(second.gear["1"], { "10": "", "11": NOW });
  assert.equal(second.since, daysAgo(4));
  const third = updateHistory(second, [raider(1, 1, { head: 11 })], "2026-12-23T12:00:00.000Z");
  assert.deepEqual(third.gear["1"], { "10": "", "11": NOW }, "a date never moves");
});

test("a raider who left keeps their dates for the day they come back, a new one starts with a baseline", () => {
  const h = updateHistory({ since: daysAgo(9), gear: { "1": { "10": "", "11": daysAgo(3) } }, days: [] }, [raider(2, 1, { head: 12 })], NOW);
  assert.deepEqual(h.gear, { "1": { "10": "", "11": daysAgo(3) }, "2": { "12": "" } });
  assert.deepEqual(updateHistory(h, [raider(1, 1, { head: 11, neck: 13 })], NOW).gear["1"], { "10": "", "11": daysAgo(3), "13": NOW });
});

test("one point per day, the last run of the day wins, 120 days kept", () => {
  const day = (d: string, bis: number) => ({ d, ilvl: 60, bis, total: 10, raiders: 1 });
  let days = addDay([day("2026-12-21", 1), day("2026-12-22", 2)], day("2026-12-22", 3));
  assert.deepEqual(days.map((x) => x.bis), [1, 3]);
  for (let i = 0; i < 130; i++) days = addDay(days, day(new Date(Date.UTC(2027, 0, 1 + i)).toISOString().slice(0, 10), i));
  assert.equal(days.length, 120);
  assert.equal(days.at(-1)!.bis, 129);
});
