import assert from "node:assert/strict";
import { test } from "node:test";
import { shares, sortSectors } from "./stageBreadth.ts";

const row = (id, all, liquid, rs60, rs20) => ({ id, label: id, count: { all: all.reduce((a, b) => a + b, 0), liquid: liquid.reduce((a, b) => a + b, 0) }, stages: { all, liquid }, rs60, rs20 });
const rows = [
  row("bank", [5, 2, 0, 9, 6], [5, 2, 0, 9, 5], -4.82, -1.38),
  row("travel", [1, 2, 1, 1, 0], [0, 1, 0, 0, 0], 25.94, 1.3),
  row("materials", [4, 1, 0, 8, 4], [0, 0, 0, 0, 0], 4.77, 1.06),
  row("other", [3, 0, 0, 1, 18], [0, 0, 0, 1, 0], null, null),
];
const ids = (scope, by) => sortSectors(rows, scope, by).map((r) => r.id);

test("tỷ lệ cộng đủ 100%, chưa có mã thì null", () => {
  assert.deepEqual(shares([1, 2, 1]), [25, 50, 25]);
  assert.equal(shares([0, 0, 0]), null);
});

test("sắp giảm dần theo cột, ngành thiếu RS xuống cuối", () => {
  assert.deepEqual(ids("all", "rs60"), ["travel", "materials", "bank", "other"]);
  assert.deepEqual(ids("all", "rs20"), ["travel", "materials", "bank", "other"]);
  assert.deepEqual(ids("all", "count"), ["bank", "other", "materials", "travel"]);
  assert.deepEqual(ids("all", "markdown"), ["materials", "bank", "travel", "other"]);
});

test("ngành không có mã đủ thanh khoản thì không hiện, danh sách gốc giữ nguyên", () => {
  assert.deepEqual(ids("liquid", "markdown"), ["other", "bank", "travel"]);
  assert.deepEqual(rows.map((r) => r.id), ["bank", "travel", "materials", "other"]);
});
