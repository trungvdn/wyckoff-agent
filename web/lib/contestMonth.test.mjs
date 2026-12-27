// Trang Giải tháng (#86): bảng theo phiên, đối thủ mặc định, khoảng cách Top 3, huy hiệu.
import assert from "node:assert/strict";
import { test } from "node:test";
import { crestOf, defaultRival, huesOf, lanesOf, mineAt, pairWith, publicSession, rowsAt, topGap } from "./contestMonth.ts";

const runner = (nickname, you, pts) => ({ nickname, you, points: pts.map(([s, roi_pct, rank]) => ({ s, roi_pct, rank, active: 1 })) });
// Phiên 2 không xếp hạng; phiên 4 đóng băng (chỉ `mine` có)
const race = {
  frames: [{ s: 1 }, { s: 3 }],
  runners: [
    runner("A", false, [[1, 5, 1], [3, 6, 1]]), runner("B", false, [[1, 3, 3], [3, 5, 2]]),
    runner("C", false, [[1, 2, 4], [3, 4.5, 3]]), runner("Lan", true, [[1, 4, 2], [3, 4, 4]]), runner("D", false, [[3, 1, 5]]),
  ],
  mine: [{ s: 1, roi_pct: 4 }, { s: 3, roi_pct: 4 }, { s: 4, roi_pct: 9 }],
};

test("bảng theo phiên và số bậc đổi", () => {
  assert.deepEqual([0, 1, 2, 3, 9].map((s) => publicSession(race, s)), [0, 1, 1, 3, 3]);
  const rows = rowsAt(race, 3);
  assert.deepEqual(rows.map((x) => [x.r.nickname, x.moved]), [["A", 0], ["B", 1], ["C", 1], ["Lan", -2], ["D", null]]);
  assert.deepEqual(rows[0].trend, [5, 6]);
  assert.equal(rowsAt(race, 1)[0].moved, null);
  assert.deepEqual([mineAt(race, 0), mineAt(race, 2).s, mineAt(race, 9).s], [null, 1, 4]);
});

test("đối thủ mặc định và khoảng cách Top 3", () => {
  const rows = rowsAt(race, 3), first = rowsAt(race, 1);
  assert.equal(race.runners[defaultRival(rows)].nickname, "C");
  assert.deepEqual(topGap(rows), { inside: false, gap: 0.5 });
  assert.deepEqual(topGap(first), { inside: true, gap: 2 });
  const lead = rows.filter((x) => x.r.you || x.r.nickname === "D");
  assert.equal(race.runners[defaultRival(lead)].nickname, "D");             // mình đứng đầu: so với người kế
  assert.equal(topGap(rows.filter((x) => !x.r.you)), null);
  assert.equal(defaultRival(rows.slice(0, 1)), null);
});

test("huy hiệu ổn định theo biệt danh", () => {
  assert.deepEqual(crestOf("Lan", true, 1), { emblem: 3, tone: "you" });
  assert.equal(crestOf("A", false, 1).tone, "gold");
  assert.deepEqual(crestOf("Minh", false, 7), crestOf("Minh", false, null));
  for (const n of ["A", "Hải Đăng", "x1", "x2", "x3"]) assert.notEqual(crestOf(n, false).emblem, 3);
});

test("Cả nhóm: người có tên, màu đường; Đối đầu: đổi người", () => {
  const rows = rowsAt(race, 3);                                              // A, B, C, Lan (mình), D
  assert.deepEqual(lanesOf(rows), [0, 1, 2, 3, 4]);
  assert.deepEqual(lanesOf(rows, 3), [0, 1, 3]);                             // ngoài nhóm đầu vẫn có mình
  assert.deepEqual([...huesOf(rows)], [[0, 1], [1, 2], [2, 3], [4, 4]]);
  assert.deepEqual(pairWith([3, 2], 1, 0), [3, 0]);
  assert.deepEqual(pairWith([3, 2], 0, 0), [0, 2]);
  assert.deepEqual(pairWith([3, 2], 1, 3), [2, 3]);
  assert.deepEqual(pairWith([3, 2], 0, 2), [2, 3]);
});
