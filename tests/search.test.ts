import { test } from "node:test";
import assert from "node:assert/strict";
import { search, type SearchEntry } from "../shared/search.js";

const entry = (kind: SearchEntry["kind"], id: string, ...names: string[]): SearchEntry => ({ kind, id, names });
const ENTRIES = [
  entry("item", "1", "Crown of the Wild King", "Couronne du roi sauvage"),
  entry("item", "2", "Head of the Beast", "Tête de la bête"),
  entry("item", "3", "Wildheart Belt", "Ceinture cœur-sauvage"),
  entry("boss", "raid/king", "The Wild King", "Le roi sauvage"),
  entry("raider", "7", "Kingsley Fixture"),
  entry("item", "4", "Uther's Strength", "Force d'Uther"),
];
const ids = (q: string, limit?: number) => search(ENTRIES, q, limit).map((e) => e.id);

test("finds a thing by its name in either language", () => {
  assert.deepEqual(ids("couronne"), ["1"]);
  assert.deepEqual(ids("crown"), ["1"]);
});

test("words come in any order, accents, case and apostrophes don't count", () => {
  assert.deepEqual(ids("sauvage roi couronne"), ["1"]);
  assert.deepEqual(ids("TETE bete"), ["2"]);
  assert.deepEqual(ids("uthers"), ["4"]);
  assert.deepEqual(ids("coeur sauvage"), ["3"]);
});

test("words of two languages don't mix into one match", () => {
  assert.deepEqual(ids("couronne wild"), []);
});

test("names that start with the search come first, then words that do, then the rest", () => {
  assert.deepEqual(ids("king"), ["7", "raid/king", "1"]);
  assert.deepEqual(ids("belt"), ["3"]);
  assert.deepEqual(ids("heart"), ["3"]);
});

test("a boss, a raider or a spec isn't lost among the items: one of its words is enough to come first", () => {
  assert.deepEqual(ids("wild"), ["raid/king", "3", "1"]);
  assert.deepEqual(ids("fixture"), ["7"]);
  assert.deepEqual(ids("ild"), ["raid/king", "3", "1"]);
});

test("an empty search finds nothing, a long one stops at the limit", () => {
  assert.deepEqual(ids("  "), []);
  assert.equal(ids("e", 2).length, 2);
});
