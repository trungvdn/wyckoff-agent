// Khung Trading Range tự vẽ: hai góc, bám nến, cầm cạnh, kéo cạnh.
import assert from "node:assert/strict";
import { test } from "node:test";
import { dragRange, gripAt, gripCursor, onEdge, rangeBox, removeSpot, snapPrice } from "./drawRange.ts";

const none = { left: false, right: false, top: false, bottom: false };

test("hai góc theo thứ tự nào cũng ra một khung; cùng nến hoặc cùng giá thì không", () => {
  const want = { from: 2, to: 9, low: 22.8, high: 24.7 };
  assert.deepEqual(rangeBox({ i: 9, price: 22.8 }, { i: 2, price: 24.7 }), want);
  assert.deepEqual(rangeBox({ i: 2, price: 22.8 }, { i: 9, price: 24.7 }), want);
  assert.equal(rangeBox({ i: 2, price: 22.8 }, { i: 2, price: 24.7 }), null);
  assert.equal(rangeBox({ i: 2, price: 22.8 }, { i: 9, price: 22.8 }), null);
});
test("bám đỉnh, đáy gần hơn; xa thì theo bước giá", () => {
  const bar = { h: 24.73, l: 22.81 }, y = (p) => (30 - p) * 20;
  assert.equal(snapPrice(24.6, y(24.6), bar, y, 8), 24.73);
  assert.equal(snapPrice(22.9, y(22.9), bar, y, 8), 22.81);
  assert.equal(snapPrice(23.77, y(23.77), bar, y, 8), 23.75);
  assert.equal(snapPrice(61.27, 0, bar, () => null, 8), 61.3);
});
test("cầm cạnh, góc, trong khung, ngoài khung", () => {
  const r = { l: 100, r: 200, t: 50, b: 90 };
  assert.deepEqual(gripAt(r, 150, 70, 7), none);
  assert.equal(onEdge(gripAt(r, 150, 70, 7)), false);
  assert.equal(gripCursor(gripAt(r, 198, 70, 7)), "ew");
  assert.equal(gripCursor(gripAt(r, 150, 52, 7)), "ns");
  assert.equal(gripCursor(gripAt(r, 101, 49, 7)), "nwse");
  assert.equal(gripCursor(gripAt(r, 201, 49, 7)), "nesw");
  assert.equal(gripAt(r, 220, 70, 7), null);
  assert.deepEqual(gripAt({ l: 100, r: 104, t: 50, b: 54 }, 104, 54, 16), { left: false, right: true, top: false, bottom: true });
});
test("kéo cạnh không vượt cạnh đối diện", () => {
  const box = { from: 5, to: 20, low: 22, high: 25 };
  assert.deepEqual(dragRange(box, { ...none, right: true }, { i: 30, price: 99 }), { ...box, to: 30 });
  assert.deepEqual(dragRange(box, { ...none, right: true }, { i: 1, price: 99 }), { ...box, to: 6 });
  assert.deepEqual(dragRange(box, { ...none, left: true, top: true }, { i: 40, price: 21 }), { ...box, from: 19 });
  assert.deepEqual(dragRange(box, { ...none, bottom: true }, { i: 0, price: 23.5 }), { ...box, low: 23.5 });
});
test("nút xóa: bên phải, hết chỗ thì bên trái, khung kín ngang thì ở trong", () => {
  const size = { width: 300, height: 200 }, at = (l, r, t = 50) => removeSpot({ l, r, t, b: t + 40 }, size, 44, 44, 36);
  assert.deepEqual(at(100, 200), { x: 210, y: 54 });
  assert.deepEqual(at(100, 280), { x: 46, y: 54 });
  assert.deepEqual(at(10, 320), { x: 246, y: 54 });
  assert.deepEqual([at(100, 200, -30).y, at(100, 200, 190).y], [36, 154]);
});
