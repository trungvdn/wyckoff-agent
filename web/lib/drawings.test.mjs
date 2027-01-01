// Nét vẽ lưu theo tài khoản: dời theo giá điều chỉnh, phần cần gửi, nét cũ của trình duyệt.
import assert from "node:assert/strict";
import { test } from "node:test";
import { noteIndex } from "./chartNotes.ts";
import { anchor, changesOf, cleanText, localPages, merge, newDrawingId, readDrawings, readPending, settle, textSpot, toChanges, unanchored, writePending } from "./drawings.ts";

const bars = [["2026-12-24", 20], ["2026-12-25", 21], ["2026-12-28", 22], ["2026-12-29", 23]].map(([t, c]) => ({ t, c }));
const at = (xs, tf = "1D") => (day) => noteIndex(xs, day, tf);
const box = { id: "khung-1", kind: "range", a: { t: "2026-12-25", price: 24 }, b: { t: "2026-12-29", price: 20 }, plain: true };

test("lưu kèm giá phiên liền trước, mở lại đúng như lúc vẽ", () => {
  const saved = anchor(bars, box, at(bars));
  assert.deepEqual(saved.a.ref, { t: "2026-12-24", c: 20 });
  assert.deepEqual(saved.b.ref, { t: "2026-12-28", c: 22 });
  assert.deepEqual(settle(bars, saved, at(bars)), box);
  assert.equal(unanchored(box), true);
  assert.equal(unanchored(saved), false);
});
test("giá cũ bị điều chỉnh thì nét dời theo, làm tròn lặt vặt thì không", () => {
  const saved = anchor(bars, box, at(bars)), cut = (f) => bars.map((b) => ({ ...b, c: b.c * f }));
  assert.deepEqual([settle(cut(0.5), saved, at(bars)).a.price, settle(cut(0.5), saved, at(bars)).b.price], [12, 10]);
  assert.equal(settle(cut(0.999), saved, at(bars)).a.price, 24);
  const short = bars.slice(2);                                   // phiên tham chiếu đã ra khỏi dữ liệu thì giữ giá
  assert.equal(settle(short, saved, at(short)).a.price, 24);
});
test("nến tuần đang chạy đổi nhãn và giá: nét vẫn ở nến đó, không dời giá", () => {
  const then = [{ t: "2026-12-25", c: 21 }, { t: "2026-12-29", c: 23 }], now = [{ t: "2026-12-25", c: 21 }, { t: "2026-12-31", c: 30 }, { t: "2027-01-08", c: 31 }];
  const saved = anchor(then, { id: "ngang-1", kind: "hline", a: { t: "2026-12-29", price: 22 } }, at(then, "1W"));
  assert.deepEqual(settle(now, saved, at(now, "1W")).a, { t: "2026-12-31", price: 22 });
});
test("chỉ gửi nét mới, nét sửa, nét xóa; ghép lại đúng thứ tự", () => {
  const [a, b, c] = ["khung-a", "khung-b", "khung-c"].map((id) => ({ ...box, id })), b2 = { ...b, plain: undefined };
  const diff = changesOf([a, b], [b2, c]);
  assert.deepEqual([...diff], [["khung-a", null], ["khung-b", b2], ["khung-c", c]]);
  assert.deepEqual(merge([a, b], diff), [b2, c]);
  assert.equal(changesOf([a, b], [a, b]).size, 0);
});
test("nét cũ của trình duyệt", () => {
  const old = [{ kind: "hline", a: { t: "2026-12-25", price: 21 } }, { kind: "slope", a: { t: "2026-12-25", price: 21 } }, null, { kind: "range", a: { t: "x", price: 1 }, b: {} }];
  const read = () => readDrawings(JSON.stringify(old), (s) => String(s.length).padStart(6, "0"));
  assert.equal(read().length, 1);
  assert.match(read()[0].id, /^cu-/);
  assert.deepEqual(read(), read());
  assert.deepEqual(readDrawings(JSON.stringify([box]), () => "x"), [box]);
  assert.deepEqual(readDrawings("{hỏng", () => "x"), []);
  assert.deepEqual(localPages(["wyckoff:pro:u1:draw:HPG:1W", "wyckoff:pro:u2:draw:HPG:1D", "wyckoff:pro:u1:note:HPG"], "u1"), [{ key: "wyckoff:pro:u1:draw:HPG:1W", symbol: "HPG", tf: "1W" }]);
  assert.match(newDrawingId(), /^[a-z0-9-]{6,40}$/);
});
test("phần chưa lưu nằm tạm trong trình duyệt giữ cả nét đã xóa", () => {
  const left = new Map([["khung-1", box], ["khung-2", null]]), raw = writePending(left);
  assert.deepEqual(readPending(raw, () => "x"), left);
  assert.deepEqual(readDrawings(raw, () => "x"), [box]);
  assert.deepEqual(toChanges("1D", left), { tf: "1D", put: [box], remove: ["khung-2"] });
  assert.equal(writePending(new Map()), null);
  assert.equal(readPending("{hỏng", () => "x").size, 0);
});
test("chữ trên biểu đồ: chỗ thả, lưu rồi mở lại, bản nằm tạm", () => {
  assert.deepEqual([textSpot(2.4, 3), textSpot(8.25, 3), textSpot(-2, 3)], [{ i: 2, dx: 0.4 }, { i: 3, dx: 5.25 }, { i: 0, dx: -2 }]);
  assert.equal(cleanText("  a\r\nb  "), "a\nb");
  assert.equal(cleanText("x".repeat(300)).length, 200);
  const chu = { id: "chu-001", kind: "text", a: { t: "2026-12-28", price: 30 }, dx: 1.5, text: "Spring?", color: "blue", box: true };
  const saved = anchor(bars, chu, at(bars));
  assert.deepEqual(settle(bars, saved, at(bars)), chu);
  assert.equal(settle(bars.map((b) => ({ ...b, c: b.c / 2 })), saved, at(bars)).a.price, 15);
  assert.deepEqual(readDrawings(JSON.stringify([chu, { ...chu, text: " " }, { ...chu, color: "x", dx: 9999 }]), () => "x"), [chu, { id: "chu-001", kind: "text", a: chu.a, dx: 0, text: "Spring?", box: true }]);
});
