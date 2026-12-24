// Phần tính ở trình duyệt của Thử nắm giữ (docs/holding-test.md).
import assert from "node:assert/strict";
import { test } from "node:test";
import { amountOf, crossAt, parseMoney, pathOf, roundMoney, sessionsToSell, ticks } from "./holding.ts";

test("số tiền nhập, quy đổi và làm tròn", () => {
  assert.equal(parseMoney("50.000.000"), 50_000_000);
  assert.equal(parseMoney(""), null);
  assert.equal(parseMoney("999.999"), null);
  assert.equal(amountOf(50_000_000, -19.36), -9_680_000);
  assert.equal(roundMoney(5_490_000), 5_500_000);
  assert.equal(roundMoney(54_900), 55_000);
  assert.equal(roundMoney(0), 0);
});

test("đường đi trừ phí, thuế như máy chủ (giá đứng yên lỗ 0,4%)", () => {
  const cost = { fee_pct: 0.15, sell_tax_pct: 0.1 };
  const p = pathOf([9, 10, 10, 8, 12], 1, 3, cost);
  assert.deepEqual(p.map((v) => Math.round(v * 100) / 100), [-0.4, -0.4, -20.32, 19.52]);
  assert.equal(crossAt(p, 20), 2);
  assert.equal(crossAt(p, 25), null);
});

test("số phiên bán hết và vạch chia", () => {
  assert.equal(sessionsToSell(50_000_000, 28_000_000_000), 1);
  assert.equal(sessionsToSell(50_000_000, 20_000_000), 3);
  assert.equal(sessionsToSell(50_000_000, 0), null);
  assert.deepEqual(ticks(-55, 112, 4), [-50, 0, 50, 100]);
  assert.ok(ticks(-12, 0, 3).every((t) => !Object.is(t, -0)));
});
