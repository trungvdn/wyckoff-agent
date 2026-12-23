// Đường đua giải tháng (#86): nội suy vị trí, xếp nhãn, mốc trục.
import assert from "node:assert/strict";
import { test } from "node:test";
import { latestAt, roiTicks, roiTrack, spreadLabels, valueAt } from "./race.ts";

test("nội suy từ vạch xuất phát 0%", () => {
  const t = roiTrack([{ s: 1, roi_pct: 2 }, { s: 3, roi_pct: -2 }]);
  assert.equal(valueAt(t, 0), 0);
  assert.equal(valueAt(t, 0.5), 1);
  assert.equal(valueAt(t, 2), 0);          // phiên 2 chưa xếp: nối thẳng
  assert.equal(valueAt(t, 9), -2);
  assert.equal(valueAt(roiTrack([]), 1), null);
  assert.equal(valueAt(roiTrack([{ s: 4, roi_pct: 1 }]), 1), 0);   // vào muộn
});

test("bản ghi mới nhất tới phiên", () => {
  const rows = [{ s: 2 }, { s: 5 }];
  assert.deepEqual([0, 2, 4, 9].map((s) => latestAt(rows, s).s), [2, 2, 2, 5]);
  assert.equal(latestAt([], 1), undefined);
});

test("nhãn không chồng nhau và không vượt đáy", () => {
  assert.deepEqual(spreadLabels([10, 12, 100], 30, 300), [10, 40, 100]);
  const ys = spreadLabels([290, 295, 300], 30, 300);
  assert.deepEqual(ys, [240, 270, 300]);
});

test("mốc trục tròn, có 0", () => {
  assert.deepEqual(roiTicks(-8.2, 9), [-5, 0, 5]);
  for (const [lo, hi] of [[-8.2, 9], [-0.4, 0.3], [-60, 140], [0, 0]]) {
    const t = roiTicks(lo, hi);
    assert.ok(t.includes(0), `${lo}..${hi}`);
    assert.ok(t.length <= 7 && t.every((x) => x >= lo && x <= hi));
  }
});
