// Ghi chú trên biểu đồ: nến của ghi chú, chỗ đặt, tìm kiếm, ghi chú cũ của trình duyệt.
import assert from "node:assert/strict";
import { test } from "node:test";
import { clampSpot, defaultSpot, edgeToward, localNotes, noteIndex, searchNotes, sortNotes } from "./chartNotes.ts";

const days = ["2026-12-24", "2026-12-25", "2026-12-28", "2026-12-29"].map((t) => ({ t }));
const weeks = ["2026-12-11", "2026-12-18", "2026-12-25", "2026-12-29"].map((t) => ({ t }));

test("nến ngày: đúng phiên, ngày nghỉ về phiên trước, ngoài dữ liệu", () => {
  assert.deepEqual(["2026-12-25", "2026-12-27", "2026-12-31", "2026-12-23"].map((d) => noteIndex(days, d, "1D")), [1, 1, 3, -1]);
});
test("nến tuần: mọi phiên trong tuần về nến của tuần đó", () => {
  assert.deepEqual(["2026-12-21", "2026-12-25", "2026-12-28", "2026-12-30", "2026-12-08", "2026-12-01"].map((d) => noteIndex(weeks, d, "1W")), [2, 2, 3, 3, 0, -1]);
  assert.equal(noteIndex([], "2026-12-25", "1W"), -1);
});

const pane = { w: 600, h: 300 }, box = { w: 200, h: 80 };
test("ghi chú chưa kéo nằm trên nến, không đủ chỗ thì xuống dưới, không đè lên ghi chú đã có", () => {
  assert.deepEqual(defaultSpot({ x: 300, high: 200, low: 240 }, box, pane, []), { x: 200, y: 94 });
  assert.equal(defaultSpot({ x: 300, high: 60, low: 90 }, box, pane, []).y, 116);
  const at = { x: 300, high: 200, low: 240 }, first = { x: 200, y: 94, ...box };
  assert.deepEqual(defaultSpot(at, box, pane, [first]), { x: 200, y: 10 });
  assert.deepEqual(defaultSpot(at, box, pane, [{ x: 0, y: 0, w: 600, h: 300 }]), { x: 218, y: 112 });
});
test("luôn nằm trọn trong vùng giá, kể cả khung hẹp hơn ghi chú", () => {
  assert.deepEqual(clampSpot({ x: 590, y: -40 }, box, pane), { x: 396, y: 4 });
  assert.deepEqual(clampSpot({ x: 50, y: 50 }, box, { w: 100, h: 60 }), { x: 4, y: 4 });
  assert.deepEqual(edgeToward({ x: 100, y: 100 }, box, { x: 150, y: 250 }), { x: 150, y: 180 });
});

const note = (id, day, text, created = "2026-12-30T08:00:00+07:00") => ({ id, day, text, created, updated: created, pos: {}, collapsed: false });
test("tìm không dấu và theo ngày, xếp phiên mới trước", () => {
  const all = [note(1, "2026-12-28", "Đợi khối lượng cạn"), note(2, "2026-12-29", "SOS"), note(3, "2026-12-29", "tối", "2026-12-30T20:00:00+07:00")];
  assert.deepEqual(searchNotes(all, "doi khoi").map((n) => n.id), [1]);
  assert.deepEqual(searchNotes(all, "29/12").map((n) => n.id), [2, 3]);
  assert.deepEqual(sortNotes(all).map((n) => n.id), [3, 2, 1]);
});
test("ghi chú cũ: chỉ của đúng tài khoản, bỏ khóa lạ và nội dung trống", () => {
  const got = localNotes([["wyckoff:pro:a:note:HPG:2026-12-28", " cũ "], ["wyckoff:pro:b:note:HPG:2026-12-28", "x"], ["wyckoff:pro:a:rules:HPG", "[]"],
    ["wyckoff:pro:a:note:HPG:hôm qua", "x"], ["wyckoff:pro:a:note:FPT:2026-12-28", "  "]], "a");
  assert.deepEqual(got, [{ key: "wyckoff:pro:a:note:HPG:2026-12-28", symbol: "HPG", day: "2026-12-28", text: "cũ" }]);
});
