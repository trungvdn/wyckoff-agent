// Dự Đoán Phiên Mai (#103): đếm hạt, phần hái được, danh hiệu.
import assert from "node:assert/strict";
import { test } from "node:test";
import { EMPTY_PLOTS, harvestOf, harvestTitle, MAX_SEEDS, seedsLeft } from "./games/pulse.ts";

const Y = [0, 3, 6, 8, 10, 11, 12, 13, 14, 15, 15];

test("còn bao nhiêu hạt", () => {
  assert.equal(seedsLeft(EMPTY_PLOTS, Y), 20);
  assert.equal(seedsLeft([[2, 2, 2, 2, 2], [0, 0, 9, 0, 0]], Y), 1);
});

test("phần hái theo ô trúng", () => {
  const plots = [[0, 1, 2, 4, 3], [10, 0, 0, 0, 0]];
  assert.equal(harvestOf(plots, [3, 0], Y), 25);
  assert.equal(harvestOf(plots, [0, 1], Y), 0);
  assert.equal(harvestOf([[10, 0, 0, 0, 0], [10, 0, 0, 0, 0]], [0, 0], Y), MAX_SEEDS);
});

test("danh hiệu", () => {
  assert.deepEqual([30, 20, 19, 12, 11, 1, 0].map(harvestTitle),
    ["Mùa bội thu!", "Mùa bội thu!", "Được mùa!", "Được mùa!", "Cũng có hoa", "Cũng có hoa", "Mất mùa"]);
});
