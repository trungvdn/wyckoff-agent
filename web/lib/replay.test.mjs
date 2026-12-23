// Bắt Nhịp Sóng Wyckoff (#103): điểm, lời giải thích, thói quen gọi.
import assert from "node:assert/strict";
import { test } from "node:test";
import { DEFAULT_RULES as R, explain, habitOf, pointsOf, titleOf, totalOf, winsOf } from "./games/replay.ts";

const wave = (beyond, system, real = true) => ({ id: "w", family: real ? "sos" : "utad", real, beyond, system });
const log = (w, mine) => ({ wave: w, mine, points: pointsOf(w, mine, R), system: pointsOf(w, w.system, R) });
const clear = wave([0.8, 1, 1, 1], { w: 0, out: true, near: false });
const slow = wave([0.1, 0.2, 0.9, 1], { w: 2, out: true, near: false });

test("mét theo số nến chờ, gọi sai thì lùi", () => {
  assert.deepEqual([0, 1, 2, 3].map((w) => pointsOf(clear, { w, out: true }, R)), [100, 90, 80, 70]);
  assert.equal(pointsOf(clear, { w: 0, out: false }, R), -50);
  const xs = [log(clear, { w: 0, out: true }), log(slow, { w: 0, out: false })];
  assert.equal(totalOf(xs, "points"), 50);
  assert.equal(totalOf(xs, "system"), 180);
  assert.equal(winsOf(xs), 1);
});

test("lời giải thích đúng với từng trường hợp", () => {
  assert.match(explain(log(clear, { w: 0, out: false }), R), /gọi Đi tiếp ngay.*ngược phía nến đóng cửa/);
  assert.match(explain(log(slow, { w: 0, out: false }), R), /chờ 2 nến.*còn sát mép, chưa đủ rõ/);
  assert.match(explain(log(slow, { w: 1, out: true }), R), /có phần may/);
  const flip = wave([-0.9, 0.7, 1, 1], { w: 0, out: false, near: false }, false);
  assert.match(explain(log(flip, { w: 1, out: true }), R), /tạm đổi phía/);
  const bad = wave([0.9, 1, 1, 1], { w: 0, out: true, near: false }, false);
  assert.match(explain(log(bad, { w: 0, out: true }), R), /Lần này hệ thống sai/);
  assert.match(explain(log(wave([0.1, 0.1, 0.1, 0.1], { w: 3, out: true, near: true }), { w: 3, out: true }), R), /chờ cả 3 nến.*đành gọi Đi tiếp\.$/);
});

test("thói quen và danh hiệu", () => {
  const near = log(slow, { w: 0, out: true }), late = log(clear, { w: 2, out: true }), good = log(clear, { w: 0, out: true });
  assert.match(habitOf([near, near, good], R), /^2 lần bạn gọi khi giá còn sát mép/);
  assert.match(habitOf([late, late, good], R), /^2 lần bạn chờ/);
  assert.match(habitOf([good, late, near], R), /Giữ nhịp/);
  const against = log(clear, { w: 0, out: false });
  assert.match(habitOf([against, against, good], R), /^2 lần bạn gọi ngược/);
  assert.match(habitOf([against, good, good], R), /gặp sóng khó/);
  assert.equal(titleOf(350), "Bạn bắt đúng nhịp!");
  assert.equal(titleOf(-250), "Sóng quật hơi mạnh");
});
