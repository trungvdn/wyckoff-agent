// Xếp nhãn trên biểu đồ trang Phương pháp Wyckoff: thẻ giá trên trục, vạch chia, ngày, chỗ trống giữa các nến.
import assert from "node:assert/strict";
import { test } from "node:test";
import { Board, around, dayMarks, overlaps, priceTicks, stackTags, visibleMarks, zoneText } from "./chartLabels.ts";

const tag = (text, y, rank, color = text) => ({ text, y, rank, color });
const apart = (placed, h) => placed.every((t, i) => i === 0 || t.at - placed[i - 1].at >= h - 0.01);

test("hai mức giá gần nhau: giá hiện tại đứng yên, mức kia dời đi và giữ thứ tự", () => {
  const out = stackTags([tag("20,35", 104, 1), tag("20,40", 100, 0), tag("22,65", 20, 2)], 18, 300);
  assert.deepEqual(out.map((t) => t.text), ["22,65", "20,40", "20,35"]);
  assert.equal(out[1].at, 100);
  assert.equal(out[2].at, 118);                          // dời xuống, chỗ thật vẫn là 104 để vẽ đường dẫn
  assert.equal(out[2].y, 104);
  assert.equal(out[0].at, 20);
  assert.ok(apart(out, 18));
});

test("mức trùng giá gộp một thẻ theo mức quan trọng hơn", () => {
  const out = stackTags([tag("17,80", 200, 2, "vàng"), tag("17,80", 200, 0, "đỏ"), tag("17,80", 200, 1, "đỏ")], 18, 300);
  assert.equal(out.length, 1);
  assert.deepEqual([out[0].color, out[0].also, out[0].rank], ["đỏ", "vàng", 0]);
});

test("chen quá nhiều mức thì bỏ mức ít quan trọng, không đè, không dời giá hiện tại", () => {
  const tags = [tag("20,00", 150, 0), ...Array.from({ length: 9 }, (_, i) => tag(`k${i}`, 146 + i, 1 + i))];
  const out = stackTags(tags, 18, 300);
  assert.ok(out.length >= 3 && out.length < tags.length);
  assert.equal(out.find((t) => t.rank === 0).at, 150);
  assert.ok(out.some((t) => t.rank === 1) && out.some((t) => t.rank === 2));
  assert.ok(apart(out, 18) && out.every((t) => Math.abs(t.at - t.y) <= 18 * 2.2 + 0.01));
});

test("mức sát mép trục vẫn nằm trọn trong trục, mức ngoài khung nhìn thì bỏ", () => {
  const out = stackTags([tag("a", 2, 1), tag("b", 299, 0), tag("c", 297, 2), tag("d", -4, 1), tag("e", 340, 1)], 18, 300);
  assert.deepEqual(out.map((t) => [t.text, t.at]), [["a", 9], ["c", 273], ["b", 291]]);
  assert.deepEqual(stackTags([], 18, 300), []);
});

test("vạch chia trục giá là bội số tròn, đủ thưa", () => {
  assert.deepEqual(priceTicks(15.4, 26.3, 25, 44), [16, 18, 20, 22, 24, 26]);
  assert.deepEqual(priceTicks(17.02, 17.31, 1000, 44), [17.05, 17.1, 17.15, 17.2, 17.25, 17.3]);
  assert.deepEqual(priceTicks(1652, 1893, 1, 44), [1700, 1750, 1800, 1850]);
  assert.deepEqual(priceTicks(5, 5, 10, 44), []);
  for (const [lo, hi, px] of [[3.2, 9.7, 40], [88, 131, 7], [0.4, 0.9, 500], [1200, 1300, 3]]) {
    const t = priceTicks(lo, hi, px, 44);
    assert.ok(t.length && t.every((v, i) => v >= lo - 0.01 && v <= hi + 0.01 && (i === 0 || (v - t[i - 1]) * px >= 43.9)), `${lo}`);
  }
});

const days = (n, from = "2026-06-01") => {
  const out = [];
  for (let t = Date.parse(from); out.length < n; t += 86_400_000) if (![0, 6].includes(new Date(t).getUTCDay())) out.push(new Date(t).toISOString().slice(0, 10));
  return out;
};

test("ngày trên trục: đủ thưa, luôn có phiên cuối, ưu tiên đầu tháng", () => {
  const d = days(150);
  for (const gap of [1, 4.2, 12, 40]) {
    const m = dayMarks(d, gap);
    assert.equal(m.at(-1), d.length - 1);
    assert.ok(m.every((i, k) => k === 0 || i - m[k - 1] >= gap), `cách ${gap}`);
  }
  const months = dayMarks(d, 18).slice(0, -1);
  assert.ok(months.filter((i) => d[i].slice(0, 7) !== d[i - 1]?.slice(0, 7)).length >= 5);
  assert.deepEqual(dayMarks([], 5), []);
});

test("nhãn ngày không bị cắt ở hai mép, không đè chữ Giả định", () => {
  const x = (i) => i * 10;
  const out = visibleMarks([0, 2, 10, 20, 28, 40], x, 400, 56, { l: 300, r: 360 });
  assert.deepEqual(out.map((m) => m.i), [10, 20]);        // 0, 2 bị cắt ở mép trái; 28 sát chữ Giả định; 40 bị cắt ở mép phải
});

const bars = Array.from({ length: 40 }, (_, i) => ({ o: 20, h: 21, l: 19, c: 20 + (i % 2 ? 0.4 : -0.4) }));
const columns = { bars, x0: 5, step: 10, y0: 500, k: -20 };                // giá 20 ở y 100, râu nến từ 80 tới 120

test("nhãn tránh nến, tránh nhau; hết chỗ thì không đặt", () => {
  const board = new Board({ l: 0, r: 400, t: 0, b: 200 }, columns);
  const spot = (l, t) => ({ l, r: l + 60, t, b: t + 20 });
  assert.equal(board.onCandles(spot(100, 90), "wick"), true);
  assert.equal(board.onCandles(spot(100, 122), "wick"), false);
  assert.equal(board.onCandles(spot(100, 109), "body"), false);             // chạm râu, không chạm thân
  assert.deepEqual(board.place([spot(100, 90), spot(100, 125)]), spot(100, 125));
  assert.deepEqual(board.place([spot(130, 128), spot(170, 128)]), spot(170, 128));
  assert.equal(board.place([spot(-10, 125), spot(390, 125), spot(100, 190)]), null);
  assert.ok(board.taken.every((a, i) => board.taken.every((b, j) => i === j || !overlaps(a, b))));
  assert.equal(board.onCandles({ l: 500, r: 560, t: 90, b: 110 }, "wick"), false);   // bên phải nến cuối
});

test("dò chỗ xen kẽ hai bên điểm bắt đầu, không ra ngoài", () => {
  assert.deepEqual(around(50, 0, 100, 30), [50, 80, 20]);
  assert.deepEqual(around(-20, 0, 70, 30), [0, 30, 60]);
  assert.deepEqual(around(10, 20, 5, 30), []);
});

test("chữ Giả định nhường chỗ cho ngày của phiên cuối, thiếu chỗ thì bỏ chữ chứ không mất ngày", () => {
  assert.deepEqual(zoneText(100, 300, 50, 115), { l: 175, r: 225 });      // đủ chỗ: nằm giữa vùng
  const near = zoneText(190, 270, 52, 206);                               // vùng hẹp trên điện thoại: dời sang phải
  assert.deepEqual(near, { l: 214, r: 266 });
  assert.deepEqual(visibleMarks([10], () => 188, 270, 36, near).map((m) => m.i), [10]);
  assert.equal(zoneText(190, 250, 52, 206), null);
  assert.equal(zoneText(190, 240, 52, null), null);
});

test("đường dẫn không đi qua nhãn đã đặt, nhãn sau không đè lên đường dẫn", () => {
  const board = new Board({ l: 0, r: 200, t: 0, b: 200 }, { bars: [], x0: 0, step: 5, y0: 0, k: 1 });
  board.add({ l: 40, r: 120, t: 60, b: 80 });
  assert.equal(board.crosses(80, 20, 80, 120), true);
  assert.equal(board.crosses(20, 20, 20, 120), false);
  board.addLine(20, 20, 20, 120);
  assert.equal(board.free({ l: 10, r: 30, t: 60, b: 80 }, null), false);
});
