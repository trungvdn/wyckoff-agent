// La Bàn Dòng Tiền (#103): đặt, lấy xu, phím số, mặt ruộng của dải bốn pha.
import assert from "node:assert/strict";
import { test } from "node:test";
import { CAP, COINS, GROUPS, NO_COINS, freeCoins, groundAt, groupOfKey, hillPath, joinNames, placedText, putCoin, spotOf } from "./games/compass.ts";

test("đặt tối đa 5 xu một nhóm, 10 xu cả bàn", () => {
  let c = NO_COINS;
  for (let i = 0; i < 7; i += 1) c = putCoin(c, "retail", 1);
  assert.equal(c.retail, CAP);
  for (let i = 0; i < 7; i += 1) c = putCoin(c, "cash_gold", 1);
  assert.equal(freeCoins(c), 0);
  assert.equal(putCoin(c, "fin_sec", 1), c);              // hết xu
  assert.equal(putCoin(NO_COINS, "fin_sec", -1), NO_COINS);
  assert.equal(freeCoins(putCoin(c, "retail", -1)), 1);
  assert.equal(freeCoins(NO_COINS), COINS);
});

test("phím số theo thứ tự trên mặt la bàn", () => {
  assert.deepEqual(GROUPS.map((g, i) => groupOfKey(`Digit${i + 1}`) === g.id && groupOfKey(`Numpad${i + 1}`) === g.id), Array(6).fill(true));
  assert.equal(groupOfKey("Digit7"), null);
  assert.equal(groupOfKey("KeyM"), null);
});

test("câu liệt kê", () => {
  assert.equal(placedText({ ...NO_COINS, retail: 3, fin_sec: 5 }), "Chứng khoán 5, Bán lẻ 3");
  assert.equal(joinNames(["materials", "cash_gold"]), "Vật liệu cùng Tiền và vàng");
  assert.equal(joinNames(["retail", "real_estate"]), "Bán lẻ và Nhà đất");
});

test("người đi trên mặt ruộng", () => {
  assert.ok(Math.abs(groundAt(0) - 0.72) < 1e-3 && Math.abs(groundAt(1) - 0.72) < 1e-3);
  [0.68, 0.56, 0.46, 0.65].forEach((y, i) => assert.ok(Math.abs(groundAt(spotOf(i)) - y) < 1e-3));
  const mid = groundAt(0.25);
  assert.ok(mid < 0.68 && mid > 0.56);
  assert.match(hillPath(100, 50), /^M0 36C/);
});
