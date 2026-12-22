import { test } from "node:test";
import assert from "node:assert/strict";
import { mostImproved, nightRecap, nightRows } from "../shared/recap.js";
import { FULL, night, pr, raider, REQ, weeks } from "./fixtures.js";

test("nightRows: averages kill parses and counts potions", () => {
  const n = night(
    [
      { kill: true, raiders: { a: pr({ parse: 80, used: { s1: 2 } }) } },
      { kill: true, raiders: { a: pr({ parse: 60 }) } },
    ],
    ["a"],
  );
  const [row] = nightRows(n, ["flaskOrElixir"], { s1: { kind: "potion", name: "Major Mana Potion" } });
  assert.equal(row.avg, 70);
  assert.equal(row.potions, 2);
  assert.equal(row.byPull.size, 2);
});

test("nightRows: met and score over counted pulls only", () => {
  const n = night(
    [
      { raiders: { a: pr({ used: FULL }) } },
      { raiders: { a: pr({ used: FULL, missing: ["food"] }) } },
      { raiders: { a: pr({ used: FULL }) } },
      { counted: false, raiders: { a: pr({ missing: ["flaskOrElixir", "food", "weapon"] }) } },
    ],
    ["a"],
  );
  const [row] = nightRows(n, REQ, {});
  assert.equal(row.counted, 3);
  assert.equal(row.met.food, 2);
  assert.equal(row.met.weapon, 3);
  assert.equal(row.score, 89);
});

test("nightRecap: wipes-only night", () => {
  const n = night([{ duration: 120 }, { duration: 45 }, { duration: 10 }], ["a"]);
  const r = nightRecap(n, nightRows(n, REQ, {}));
  assert.equal(r.pulls, 3);
  assert.equal(r.kills, 0);
  assert.equal(r.wipes, 2);
  assert.deepEqual(r.bestParses, []);
  assert.equal(r.avgParse, null);
  assert.equal(r.durationS, 3600);
});

test("nightRecap: best parses keep one per raider, top 5", () => {
  const n = night(
    [
      {
        boss: 1,
        kill: true,
        raiders: {
          a: pr({ parse: 99, amount: 900, metric: "dps" }),
          b: pr({ parse: 50 }),
          c: pr({ parse: 60 }),
          d: pr({ parse: 70 }),
          e: pr({ parse: 80 }),
          f: pr({ parse: 40 }),
        },
      },
      { boss: 2, kill: true, raiders: { a: pr({ parse: 95 }) } },
    ],
    ["a", "b", "c", "d", "e", "f"],
  );
  const r = nightRecap(n, nightRows(n, REQ, {}));
  assert.deepEqual(
    r.bestParses.map((x) => [x.key, x.parse]),
    [["a", 99], ["e", 80], ["d", 70], ["c", 60], ["b", 50]],
  );
  assert.deepEqual(r.bestParses[0], { key: "a", boss: 1, parse: 99, amount: 900, metric: "dps" });
  assert.equal(r.avgParse, 70.6); // (99+50+60+70+80+40+95) / 7
});

test("nightRecap: to fix lists requirements met on under 70% of counted pulls", () => {
  const pulls = Array.from({ length: 10 }, (_, i) => ({
    raiders: {
      b: pr({ used: FULL, missing: i < 4 ? (["weapon"] as const).slice() : [] }),
      c: pr({ used: FULL, missing: i < 3 ? (["weapon"] as const).slice() : [] }),
    },
  }));
  const n = night(pulls, ["b", "c"]);
  const r = nightRecap(n, nightRows(n, REQ, {}));
  assert.deepEqual(r.toFix, [{ key: "b", missing: [{ req: "weapon", n: 4 }], of: 10 }]);
  assert.equal(r.toFixMore, 0);
});

test("nightRecap: to fix is capped at 5, worst first", () => {
  const keys = ["a", "b", "c", "d", "e", "f", "g"];
  // raider i misses food on (i + 4) of 10 pulls: a 4, b 5, ... g 10
  const pulls = Array.from({ length: 10 }, (_, p) => ({
    raiders: Object.fromEntries(keys.map((k, i) => [k, pr({ used: FULL, missing: p < i + 4 ? (["food"] as const).slice() : [] })])),
  }));
  const n = night(pulls, keys);
  const r = nightRecap(n, nightRows(n, REQ, {}));
  assert.deepEqual(r.toFix.map((x) => x.key), ["g", "f", "e", "d", "c"]);
  assert.equal(r.toFixMore, 2);
});

test("nightRecap: first deaths need at least 2", () => {
  const n = night(
    [
      { raiders: { a: pr({ used: FULL, death: { t: 30, by: null, first: true } }), b: pr({ used: FULL }) } },
      { raiders: { a: pr({ used: FULL, death: { t: 40, by: null, first: true } }), b: pr({ used: FULL, death: { t: 50, by: null, first: false } }) } },
      { raiders: { b: pr({ used: FULL, death: { t: 20, by: null, first: true } }) } },
    ],
    ["a", "b"],
  );
  assert.deepEqual(nightRecap(n, nightRows(n, REQ, {})).firstDeaths, [{ key: "a", n: 2 }]);
});

test("mostImproved: positive deltas of present raiders, at most n", () => {
  const rs = [
    raider("up", { weeks: weeks([60, 70]) }),
    raider("up2", { weeks: weeks([70, 75]) }),
    raider("down", { weeks: weeks([80, 75]) }),
    raider("one", { weeks: weeks([90]) }),
    raider("away", { weeks: weeks([50, 70]) }),
  ];
  const present = new Set(["up", "up2", "down", "one"]);
  assert.deepEqual(mostImproved(rs, present), [{ key: "up", delta: 10 }, { key: "up2", delta: 5 }]);
  assert.deepEqual(mostImproved(rs, present, 1), [{ key: "up", delta: 10 }]);
});
