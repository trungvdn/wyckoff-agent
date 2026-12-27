// Trang một giải nhóm (#102): bảng theo phiên, chênh lệch hai người.
import assert from "node:assert/strict";
import { test } from "node:test";
import { duelGap, leagueRowsAt } from "./leagueRace.ts";

const runner = (nickname, you, pts) => ({ nickname, you, points: pts.map(([s, rank, score, roi_pct]) => ({ s, rank, score, roi_pct })) });
// Phiên 2 không xếp hạng, C vào từ phiên 3
const race = {
  format: "score", last: 3, frames: [{ s: 1 }, { s: 3 }],
  runners: [runner("Lan", true, [[1, 1, 70, 1], [3, 2, 71.24, 2.004]]), runner("B", false, [[1, 2, 60, 0], [3, 1, 74.25, 1.5]]), runner("C", false, [[3, 3, 50, -1]])],
};

test("bảng theo phiên đã xếp hạng gần nhất", () => {
  assert.deepEqual([0, 1, 2, 3].map((s) => leagueRowsAt(race, s).map((x) => x.r.nickname).join("")), ["", "LanB", "LanB", "BLanC"]);
});

test("chênh lệch khớp với số đang hiển thị", () => {
  const [b, lan] = leagueRowsAt(race, 3);
  assert.equal(duelGap("score", lan, b), -3.1);   // 71,2 và 74,3
  assert.equal(duelGap("roi", lan, b), 0.5);
});
