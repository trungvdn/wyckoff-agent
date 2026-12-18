// Test lớp diễn đạt điều kiện Markdown (câu gốc lấy đúng mẫu của wyckoff/revision.py). Chạy: `node --test lib/*.test.mjs`.
import assert from "node:assert/strict";
import { test } from "node:test";
import { parseVn, plainCondition } from "./wyckoffText.ts";

const pct = (x) => (Math.round(x * 100) / 100).toString().replace(".", ",");
const c = (key, met, detail, label = "x") => ({ key, met, detail, label });

test("đọc số kiểu Việt Nam", () => {
  assert.equal(parseVn("1.648,63"), 1648.63);
  assert.equal(parseVn("0,91"), 0.91);
  assert.equal(parseVn("abc"), null);
});

test("phá vỡ hỗ trợ: giữ số của engine, thêm khoảng cách % so với hỗ trợ", () => {
  const p = plainCondition(c("breakdown", true, "close 1.648,63 so với hỗ trợ 1.689,84, thủng từ 1.687,45"), pct);
  assert.equal(p.text, "Giá đóng cửa 1.648,63 thấp hơn vùng hỗ trợ 1.689,84 khoảng 2,44% (phiên thủng hỗ trợ đóng cửa ở 1.687,45).");
  assert.equal(p.raw, "close 1.648,63 so với hỗ trợ 1.689,84, thủng từ 1.687,45");
});

test("chưa có cấu trúc LH–LL đầy đủ: nói rõ phần còn thiếu", () => {
  const p = plainCondition(c("lh_ll", false, "1 đỉnh thấp hơn, 0 đáy thấp hơn sau khi thủng"), pct);
  assert.equal(p.label, "Chưa hình thành cấu trúc giảm hoàn chỉnh");
  assert.equal(p.text, "Sau khi thủng hỗ trợ: 1 đỉnh thấp hơn, chưa ghi nhận đáy thấp hơn.");
  assert.deepEqual(p.terms, ["LH–LL"]);
});

test("nhịp hồi yếu, cung áp đảo, không có cầu", () => {
  assert.equal(plainCondition(c("weak_rally", true, "hồi 36,1% nhịp giảm, volume nhịp hồi 0,91x so với nhịp giảm 0,97x"), pct).text,
    "Giá chỉ hồi 36,1% nhịp giảm trước đó; khối lượng nhịp hồi bằng 0,91 lần trung bình, nhịp giảm 0,97 lần.");
  assert.match(plainCondition(c("supply", true, "phiên giảm: volume 0,93x, biên độ 0,96 ATR; phiên tăng: volume 0,92x, biên độ 0,84 ATR"), pct).text,
    /^Phiên giảm: khối lượng 0,93 lần trung bình, biên độ 0,96 ATR; phiên tăng: 0,92 lần, 0,84 ATR\.$/);
  const d = plainCondition(c("no_demand", true, "không có SOS, không có phiên demand vượt đỉnh gần nhất"), pct);
  assert.match(d.text, /SOS/);
  assert.deepEqual(d.terms, ["SOS"]);
});

test("mẫu câu lạ: trả nguyên văn đã viết hoa, không bịa nội dung", () => {
  const p = plainCondition(c("other", false, "chưa tách được nhịp giảm và nhịp hồi", "Nhịp hồi yếu"), pct);
  assert.equal(p.text, "Chưa tách được nhịp giảm và nhịp hồi.");
  assert.equal(p.label, "Nhịp hồi yếu");
});
