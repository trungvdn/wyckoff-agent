// Phần tính ở trình duyệt của Cổ tức hay gửi tiết kiệm (docs/dividend-deposit.md).
import assert from "node:assert/strict";
import { test } from "node:test";
import { amountsOf, choiceFrom, choiceQuery, DEFAULT_CHOICE, parseCapital, parseRate, periodRows, periodSteps, pickSymbol, verdictOf } from "./dividends.ts";

test("lãi suất: dấu chấm và dấu phẩy đều là phần thập phân", () => {
  assert.equal(parseRate("5.5"), 5.5);
  assert.equal(parseRate(" 5,5 % "), 5.5);
  assert.equal(parseRate("0"), 0);
  assert.equal(parseRate("20"), 20);
  assert.equal(parseRate("5,5254"), 5.525);
  for (const bad of ["", "55", "20,1", "-1", "5,5,5", "abc", "5."]) assert.equal(parseRate(bad), null, bad);
});

test("số vốn: đủ số, có dấu chấm, viết tắt", () => {
  for (const s of ["100000000", "100.000.000", "100 000 000", "100tr", "100 triệu", "0,1 tỷ", "100.000.000 đ"]) assert.equal(parseCapital(s), 100_000_000, s);
  assert.equal(parseCapital("1,5 tỷ"), 1_500_000_000);
  assert.equal(parseCapital("1.500 "), null);
  for (const bad of ["", "999.999", "100.000.000.001", "1.00.000", "abc", "-5tr"]) assert.equal(parseCapital(bad), null, bad);
});

test("lựa chọn trên địa chỉ đi và về như nhau", () => {
  const read = (q) => { const p = new URLSearchParams(q); return choiceFrom((k) => p.get(k) ?? ""); };
  assert.deepEqual(read(""), DEFAULT_CHOICE);
  assert.equal(choiceQuery(DEFAULT_CHOICE), "?ma=VNM&nam=5");
  const c = { symbol: "REE", years: 10, reinvest: false, tax: false, rate: 5.5 };
  assert.deepEqual(read(choiceQuery(c)), c);
  assert.deepEqual(read("ma=<script>&nam=2&lai-suat=99"), DEFAULT_CHOICE);
  assert.equal(read("lai-suat=0").rate, 0);
});

test("đổi mã: chưa đủ số năm đang xem thì về mốc dài nhất tính được", () => {
  const symbols = [{ symbol: "FPT", name: "", max_years: 10 }, { symbol: "TPB", name: "", max_years: 5 }, { symbol: "DPM", name: "", max_years: 0 }];
  assert.deepEqual(pickSymbol(symbols, "TPB", 10), { symbol: "TPB", years: 5 });
  assert.deepEqual(pickSymbol(symbols, "TPB", 3), { symbol: "TPB", years: 3 });
  assert.deepEqual(pickSymbol(symbols, "FPT", 10), { symbol: "FPT", years: 10 });
  assert.deepEqual(pickSymbol(symbols, "DPM", 10), { symbol: "DPM", years: 10 });      // chưa có giá: để máy chủ báo lý do
});

const view = (stock, bank, periods, reinvest = false) => ({ symbol: "AAA", years: periods.length, reinvest, stock: { pending: 0, ...stock }, bank,
  periods: periods.map(([dividend, interest]) => ({ dividend, interest })) });
const words = (v) => `${v / 1e6} triệu`;
const say = (v) => verdictOf(v, amountsOf(v, 100_000_000), words);

test("các số trên màn hình cộng trừ khớp nhau ở mọi số vốn", () => {
  const v = view({ total: 0.864386184321, price_only: 0.507123456789, dividends: 0.289998054321 }, { total: 1.312595384567, interest: 0.312595384567 }, [[0.1, 0.05]]);
  for (const c of [1_000_000, 100_000_000, 123_456_789, 99_999_999_999]) {
    const a = amountsOf(v, c);
    assert.equal(a.price + a.income, a.pnl);
    assert.equal(a.total - a.bank, a.diff);
    assert.equal(c + a.pnl, a.total);
    assert.ok(Object.values(a).every(Number.isInteger));
  }
});

test("cách tính một kỳ: các đợt cộng lại đúng bằng số ở bảng", () => {
  const amounts = [0.0123456789, 0.0234567891, 0.0045678912], per = [500, 1000, 200];
  const moves = amounts.map((amount, i) => ({ kind: "cash", day: `2025-0${i + 1}-10`, pay_day: i === 2 ? "2026-02-01" : `2025-0${i + 2}-10`, held: amount / 0.95 / per[i], per_share: per[i], amount }));
  moves.push({ kind: "stock", day: "2025-06-10", held: 2.5e-5, ratio_pct: 10, shares: 2.5e-6 });
  const dividend = amounts.reduce((a, b) => a + b);
  const v = { tax: true, to: "2025-12-25", stock: { total: 1, price_only: 1, dividends: dividend, pending: 0 }, bank: { total: 1.0525, interest: 0.0525 },
    periods: [{ from: "2024-12-25", to: "2025-12-25", dividend, interest: 0.0525, principal: 1, held: [2.5e-5, 2.75e-5], moves }] };
  for (const c of [1_000_000, 100_000_000, 123_456_789, 100_000_000_000]) {
    const s = periodSteps(v, 0, c);
    assert.equal(s.cash.reduce((sum, x) => sum + x.net, 0), s.dividend);
    assert.equal(s.gap, s.dividend - s.interest);
    assert.ok(s.cash.every((x) => x.gross - x.tax === x.net && Number.isInteger(x.gross) && x.tax >= 0));
    assert.deepEqual(s.cash.map((x) => x.waiting), [false, false, true]);
    assert.ok(Math.abs(s.moves[0].shares - 2.5e-6 * c) < 1e-6 && s.moves.length === 1);
  }
  const free = periodSteps({ ...v, tax: false }, 0, 100_000_000);
  assert.ok(free.cash.every((x) => x.tax === 0 && x.gross === x.net));
});

test("bảng từng năm: các dòng cộng lại đúng bằng dòng tổng và khối tích lũy", () => {
  const cash = [0.0123456785, 0.0234567895, 0.0345678905, 0.0456789015], paid = [0.0650000005, 0.0692250005, 0.0774108565, 0.0823912385];
  const sum = (xs) => xs.reduce((a, b) => a + b, 0);
  const v = view({ total: 1.2, price_only: 1.1, dividends: sum(cash) }, { total: 1 + sum(paid), interest: sum(paid) }, cash.map((d, i) => [d, paid[i]]));
  v.periods.forEach((p, i) => { p.stock_pct = [15, 0, 10, 20][i]; p.held = [1e-5 * (i + 1), 1e-5 * (i + 2)]; });
  for (const c of [1_000_000, 100_000_000, 123_456_789, 100_000_000_000]) {
    const { rows, total } = periodRows(v, c), a = amountsOf(v, c);
    for (const key of ["dividend", "interest", "gap"]) assert.equal(sum(rows.map((r) => r[key])), total[key], key);
    assert.deepEqual([total.dividend, total.interest], [a.dividends, a.interest]);
    rows.forEach((r, i) => assert.ok(Math.abs(r.dividend - cash[i] * c) <= 1 && Math.abs(r.interest - paid[i] * c) <= 1));
    assert.equal(total.shares, rows[3].shares);                          // số đang giữ, không cộng các năm
    assert.ok(Math.abs(rows[0].shares - 2e-5 * c) < 1e-6);
    assert.ok(Math.abs(total.stock_pct - 51.8) < 1e-9);                  // 1,15 × 1,1 × 1,2
  }
});

test("kết luận theo tổng tài sản, trái chiều thì nêu lý do", () => {
  let r = say(view({ total: 0.81, price_only: 0.5, dividends: 0.31 }, { total: 1.28, interest: 0.28 }, [[0.2, 0.14], [0.11, 0.14]]));
  assert.equal(r.title, "AAA thấp hơn gửi tiết kiệm 47 triệu");
  assert.equal(r.text, "Cổ tức vượt tiền lãi ở 1/2 năm, cộng cả kỳ cao hơn 3 triệu, nhưng giá cổ phiếu làm mất 50 triệu.");
  r = say(view({ total: 2, price_only: 1.9, dividends: 0.1 }, { total: 1.12, interest: 0.12 }, [[0.05, 0.06], [0.05, 0.06]]));
  assert.equal(r.title, "AAA cao hơn gửi tiết kiệm 88 triệu");
  assert.equal(r.text, "Không năm nào cổ tức vượt tiền lãi, cộng cả kỳ thấp hơn 2 triệu. Giá cổ phiếu cộng thêm 90 triệu.");
  r = say(view({ total: 0.75, price_only: 0.75, dividends: 0 }, { total: 1.05, interest: 0.05 }, [[0, 0.05]]));
  assert.equal(r.text, "AAA không trả cổ tức tiền mặt trong kỳ. Giá cổ phiếu làm mất thêm 25 triệu.");
  r = say(view({ total: 1.06, price_only: 1.02, dividends: 0.04 }, { total: 1.08, interest: 0.08 }, [[0.04, 0.08]]));
  assert.equal(r.text, "Cổ tức cả năm thấp hơn tiền lãi 4 triệu. Giá cổ phiếu cộng thêm 2 triệu, chưa đủ bù.");
  r = say(view({ total: 1.1, price_only: 1, dividends: 0.1 }, { total: 1.1, interest: 0.1 }, [[0.1, 0.1]]));
  assert.equal(r.title, "AAA bằng gửi tiết kiệm");
});

test("các phần trong câu kết luận cộng lại đúng bằng chênh lệch", () => {
  // tái đầu tư: cổ phiếu mua bằng cổ tức cũng lãi, lỗ nên phải có trong câu
  let r = say(view({ total: 0.86, price_only: 0.62, dividends: 0.29 }, { total: 1.31, interest: 0.31 }, [[0.2, 0.15], [0.09, 0.16]], true));
  assert.equal(r.title, "AAA thấp hơn gửi tiết kiệm 45 triệu");
  assert.equal(r.text, "Cổ tức vượt tiền lãi ở 1/2 năm, cộng cả kỳ thấp hơn 2 triệu. Giá cổ phiếu làm mất thêm 38 triệu, cổ phiếu mua bằng cổ tức lỗ 5 triệu.");
  r = say(view({ total: 1.07, price_only: 1.05, dividends: 0.03 }, { total: 1.08, interest: 0.08 }, [[0.03, 0.08]], true));
  assert.equal(r.text, "Cổ tức cả năm thấp hơn tiền lãi 5 triệu. Giá cổ phiếu cộng thêm 5 triệu, cổ phiếu mua bằng cổ tức lỗ 1 triệu, chưa đủ bù.");
  const num = (s) => Number(s), money = /(cao hơn|thấp hơn|vượt|cộng thêm|làm mất(?: thêm)?|lãi|lỗ)(?: tiền lãi)? (\d+) triệu/g;
  for (const total of [70, 95, 108, 112, 140]) for (const price of [60, 99, 101, 130]) for (const dividends of [5, 12, 30]) for (const reinvest of [true, false]) {
    const stock = { total: (reinvest ? total : price + dividends) / 100, price_only: price / 100, dividends: dividends / 100 };
    const v = view(stock, { total: 1.12, interest: 0.12 }, [[dividends / 200, 0.06], [dividends / 200, 0.06]], reinvest), a = amountsOf(v, 100_000_000), { text } = say(v);
    const sum = [...text.matchAll(money)].reduce((s, [, word, n]) => s + (/thấp|mất|lỗ/.test(word) ? -num(n) : num(n)), 0);
    assert.equal(sum, a.diff / 1e6, `${JSON.stringify(stock)} ${text}`);
  }
});
