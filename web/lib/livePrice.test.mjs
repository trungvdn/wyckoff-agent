// Chạy: node --test web/lib/livePrice.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import { livePrice } from "./livePrice.ts";

const row = (symbol, as_of = "2026-12-30") => ({ symbol, as_of });
const board = { status: "live", session_day: "2026-12-31", stocks: { GEE: [58, -1.69, "down"], PC1: [16.2, 1.57, "up"] } };
const src = (bar, session = true) => ({ session, symbol: "GEE", bar });
const bar = (status, quote) => ({ status, bar: null, updated: null, note: null, quote });

test("mã đang xem cùng số với thanh mã, không lấy giá chung", () => {
  assert.deepEqual(livePrice(row("GEE"), src(bar("live", { price: 59.5, change_pct: 0.85 })), board), { price: 59.5, pct: 0.85 });
  // Thanh mã đang hiện giá đóng cửa (chờ khớp, giá điều chỉnh) thì dòng cũng vậy
  assert.equal(livePrice(row("GEE"), src(bar("waiting", null)), board), null);
  assert.equal(livePrice(row("GEE"), src(bar("held", { price: 59.5, change_pct: 0.85 })), board), null);
});

test("mã khác và mã vừa chuyển tới lấy giá trong phiên chung; thiếu thì null", () => {
  assert.deepEqual(livePrice(row("PC1"), src(null), board), { price: 16.2, pct: 1.57 });
  assert.deepEqual(livePrice(row("GEE"), src(null), board), { price: 58, pct: -1.69 });
  assert.equal(livePrice(row("ABC"), src(null), board), null);
  assert.equal(livePrice(row("PC1"), src(null), null), null);
});

test("tắt Trực tiếp, ngoài phiên hoặc dòng đã có số của phiên này thì giữ giá đóng cửa", () => {
  assert.equal(livePrice(row("PC1"), src(null, false), board), null);
  assert.equal(livePrice(row("PC1", "2026-12-31"), src(null), board), null);
});
