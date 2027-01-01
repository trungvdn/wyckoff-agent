// Chạy: node --test web/lib/livePrice.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import { liveBoardRow, livePrice, quoteState } from "./livePrice.ts";

const row = (symbol, as_of = "2026-12-30") => ({ symbol, as_of });
const board = { status: "live", session_day: "2026-12-31", stocks: { GEE: [58, -1.69, "down"], PC1: [16.2, 1.57, "up"] } };
const src = (bar, session = true) => ({ session, symbol: "GEE", bar });
const bar = (status, quote) => ({ status, bar: null, updated: null, note: null, quote });

test("mã đang xem cùng số với thanh mã, không lấy giá chung", () => {
  assert.deepEqual(livePrice(row("GEE"), src(bar("live", { price: 54.9, change_pct: -6.95, ref: 59, ceiling: 63.1, floor: 54.9 })), board), { price: 54.9, pct: -6.95, state: "floor" });
  // Thanh mã đang hiện giá đóng cửa (chờ khớp, giá điều chỉnh) thì dòng cũng vậy
  assert.equal(livePrice(row("GEE"), src(bar("waiting", null)), board), null);
  assert.equal(livePrice(row("GEE"), src(bar("held", { price: 59.5, change_pct: 0.85 })), board), null);
});

test("mã khác và mã vừa chuyển tới lấy giá trong phiên chung; thiếu thì null", () => {
  assert.deepEqual(livePrice(row("PC1"), src(null), board), { price: 16.2, pct: 1.57, state: "up" });
  assert.deepEqual(livePrice(row("GEE"), src(null), board), { price: 58, pct: -1.69, state: "down" });
  assert.equal(livePrice(row("ABC"), src(null), board), null);
  assert.equal(livePrice(row("PC1"), src(null), null), null);
});

test("tắt Trực tiếp, ngoài phiên hoặc dòng đã có số của phiên này thì giữ giá đóng cửa", () => {
  assert.equal(livePrice(row("PC1"), src(null, false), board), null);
  assert.equal(livePrice(row("PC1", "2026-12-31"), src(null), board), null);
});

const line = (symbol, more = {}) => ({ symbol, session: "2026-12-30", live: false, price: 10, change_pct: -2, price_state: "down", ...more });

test("cột mã Đặt lệnh: mã đang xem cùng số với biểu đồ, mã khác lấy giá trong phiên chung", () => {
  const chart = { symbol: "GEE", price: 59.5, pct: 0.85, state: "up" };
  const pick = (r) => [r.price, r.change_pct, r.price_state];
  assert.deepEqual(pick(liveBoardRow(line("GEE"), chart, board)), [59.5, 0.85, "up"]);
  assert.deepEqual(pick(liveBoardRow(line("PC1"), chart, board)), [16.2, 1.57, "up"]);
  // Dòng trực tiếp tải 30 giây một lần cũng theo giá mới hơn
  assert.deepEqual(pick(liveBoardRow(line("PC1", { session: "2026-12-31", live: true }), chart, board)), [16.2, 1.57, "up"]);
  assert.deepEqual(pick(liveBoardRow(line("ABC"), chart, board)), [10, -2, "down"]);
  assert.deepEqual(pick(liveBoardRow(line("PC1"), null, null)), [10, -2, "down"]);
});

test("cột mã Đặt lệnh: đứng giá màu tham chiếu, chưa khớp lệnh thì để trống", () => {
  const flat = { status: "live", session_day: "2026-12-31", stocks: { HPG: [18.25, 0, "unchanged"] } };
  assert.equal(liveBoardRow(line("HPG"), null, flat).price_state, "ref");
  assert.equal(liveBoardRow(line("HPG", { session: "2026-12-31", live: true, price: null }), null, flat).price, null);
});

test("trạng thái giá theo tham chiếu, trần, sàn", () => {
  const q = (price, ref = 10) => quoteState({ price, ref, ceiling: 10.7, floor: 9.3 });
  assert.deepEqual([q(10.7), q(9.3), q(10), q(10.1), q(9.9), q(10, null)], ["ceiling", "floor", "ref", "up", "down", null]);
});
