// Thử Thách Bản Lĩnh Vào Lệnh (#103): giá từng bậc, xem trước lệnh, phím mũi tên.
import assert from "node:assert/strict";
import { test } from "node:test";
import { STEP_MAX, STEP_MIN, moveStep, moveText, previewOf, priceK, worstBeat } from "./games/order.ts";

const buy = { id: "dong", name: "Chợ đông", side: "buy", base_vnd: 24000, tick_vnd: 50, beats: 4, forced: false };
const sell = { ...buy, id: "gap", side: "sell", base_vnd: 32000, forced: true };
const beat = { mission: buy, beat: 1, rem: 8, a: 1, levels: [2, 3, 2, 3, 2, 2], mine: 2, them: 2 };

test("bậc giá tính theo phía người chơi", () => {
  assert.equal(priceK(buy, 2), 24.1);
  assert.equal(priceK(sell, 2), 31.9);
});

test("xem trước: khớp ngay từng bậc, phần còn lại đứng chờ", () => {
  assert.deepEqual(previewOf(beat, 2), { take: [2, 3], now: 5, rest: 3 });
  assert.deepEqual(previewOf(beat, 0), { take: [], now: 0, rest: 8 });
  assert.deepEqual(previewOf({ ...beat, rem: 1 }, 3), { take: [1], now: 1, rest: 0 });
});

test("mũi tên phải là giá cao hơn, không ra ngoài phạm vi", () => {
  assert.equal(moveStep(buy, 0, 1), 1);
  assert.equal(moveStep(sell, 0, 1), -1);
  assert.equal(moveStep(buy, STEP_MAX, 1), STEP_MAX);
  assert.equal(moveStep(sell, STEP_MIN, 1), STEP_MIN);
});

test("tin sau nhịp và nhịp đáng xem", () => {
  const r = { now: 0, climbed: 0, wait: 2, rem: 6, move: -1, a: 0, bell: null };
  assert.deepEqual(moveText(buy, r), ["2 thùng tới tận nơi", "Giá xuống 1 bậc"]);
  assert.deepEqual(moveText(sell, { ...r, wait: 0, move: 0 }), ["Không ai tới", "Giá đứng yên"]);
  assert.deepEqual(moveText(buy, { ...r, wait: 0, rem: 0, move: 2 }), [null, "Giá lên 2 bậc"]);
  assert.equal(worstBeat({ beats: [{ same: true }, { same: false }] }), 1);
  assert.equal(worstBeat({ beats: [{ same: true }] }), 0);
});
