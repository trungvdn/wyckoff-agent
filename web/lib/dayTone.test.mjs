// Màu % trong phiên theo bảng điện (.claude/rules/money.md)
import assert from "node:assert/strict";
import { test } from "node:test";
import { dayTone, signTone } from "./dayTone.ts";

test("trần tím, sàn xanh lơ, còn lại theo dấu", () => {
  assert.equal(dayTone(6.9, "ceiling"), "text-ceiling");
  assert.equal(dayTone(-6.98, "floor"), "text-floor");
  assert.equal(dayTone(-1.8, "down"), "text-neg");
  assert.equal(dayTone(1.8, null), "text-pos");
  assert.equal(dayTone(0, "unchanged"), "text-ref");
  assert.equal(dayTone(null, undefined), "text-muted");
  assert.equal(signTone(-6.98), "text-neg");
});
