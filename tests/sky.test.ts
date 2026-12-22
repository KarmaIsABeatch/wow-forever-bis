import { test } from "node:test";
import assert from "node:assert/strict";
import { skyLayout } from "../shared/sky.js";

const SKY = { width: 900, height: 400, cols: 9, r: 8, min: 50, max: 70 };
const star = (id: number, col: number, value: number) => ({ id, col, value });

test("the better the gear, the higher the star", () => {
  const [low, high] = skyLayout([star(1, 0, 55), star(2, 0, 65)], SKY);
  assert.ok(high.y < low.y);
  assert.equal(low.y, 300);
  assert.equal(high.y, 100);
});

test("a star stays inside its class's column, whatever the crowd", () => {
  const crowd = Array.from({ length: 12 }, (_, i) => star(i, 4, 60 + (i % 3) * 0.2));
  for (const s of skyLayout(crowd, SKY)) {
    assert.ok(s.x >= 400 + SKY.r && s.x <= 500 - SKY.r, `x ${s.x}`);
  }
});

test("no star hides the centre of another", () => {
  const stars = [...Array.from({ length: 6 }, (_, i) => star(i, 2, 61)), ...Array.from({ length: 6 }, (_, i) => star(10 + i, 3, 61.1))];
  const placed = skyLayout(stars, SKY);
  for (const a of placed) for (const b of placed) {
    if (a.id < b.id) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= SKY.r, `${a.id} and ${b.id}`);
  }
});

test("values outside the scale stay in the sky, and the layout never changes by itself", () => {
  const stars = [star(1, 0, 12), star(2, 8, 99)];
  const placed = skyLayout(stars, SKY);
  assert.deepEqual(placed.map((s) => s.y), [400, 0]);
  assert.deepEqual(skyLayout(stars, SKY), placed);
});
