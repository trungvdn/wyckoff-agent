// Test bộ chọn sự kiện Wyckoff của bản xem trước trang Thị trường. Chạy: `node --test lib/` (Node có type stripping).
import assert from "node:assert/strict";
import { test } from "node:test";
import { pickEvents } from "./wyckoffEvents.ts";

const ev = (kind, t, i, status, current) => ({ kind, t, i, price: 100, above: false, current, status });

test("sự kiện đã xác nhận của trading range cũ không đại diện cho cấu trúc hiện tại", () => {
  // Lỗi video V4.1: panel hiện "Test · 27/11/2024 · Đã xác nhận" trong khi cấu trúc hiện tại không có sự kiện còn hiệu lực
  const p = pickEvents([ev("Test", "2024-11-27", 1350, "confirmed", false), ev("Spring", "2026-10-20", 1830, "rejected", true)], 1752);
  assert.equal(p.latest, null);
  assert.deepEqual(p.history.map((e) => e.t), ["2024-11-27"]);
});

test("sự kiện đã xác nhận rồi bị bác bỏ không còn là sự kiện gần nhất", () => {
  const p = pickEvents([ev("SC", "2026-09-01", 1800, "confirmed", true), ev("Spring", "2026-10-20", 1830, "rejected", true)], 0);
  assert.equal(p.latest.kind, "SC");
  assert.equal(p.current.length, 2);
});

test("cấu trúc hiện tại không có sự kiện hợp lệ thì latest là null, lịch sử giữ nguyên", () => {
  const p = pickEvents([ev("AR", "2025-01-02", 1400, "potential", false)], 1752);
  assert.equal(p.latest, null);
  assert.equal(p.current.length, 0);
  assert.equal(p.history.length, 1);
});

test("sự kiện ngoài khung biểu đồ vẫn được chọn nếu thuộc cấu trúc hiện tại", () => {
  const p = pickEvents([ev("SC", "2026-05-01", 1700, "confirmed", true)], 1752);
  assert.equal(p.latest.kind, "SC");
  assert.equal(p.inChart.length, 0);
});

test("nhiều trạng thái: lấy sự kiện chưa bác bỏ mới nhất theo thứ tự nến, kể cả chưa xác nhận", () => {
  const p = pickEvents([
    ev("SC", "2026-09-01", 1800, "confirmed", true),
    ev("ST", "2026-09-20", 1812, "potential", true),
    ev("Spring", "2026-10-20", 1830, "rejected", true),
  ], 1752);
  assert.equal(p.latest.kind, "ST");
  assert.equal(p.latest.status, "potential");
  assert.deepEqual(p.inChart.map((e) => e.kind), ["SC", "ST", "Spring"]);
});

test("lịch sử bỏ sự kiện bị bác bỏ, mới nhất trước, giới hạn số dòng", () => {
  const xs = Array.from({ length: 8 }, (_, k) => ev("UT", `2022-0${k + 1}-01`, 600 + k, k % 2 ? "rejected" : "confirmed", false));
  const p = pickEvents(xs, 0, 3);
  assert.deepEqual(p.history.map((e) => e.i), [606, 604, 602]);
});
