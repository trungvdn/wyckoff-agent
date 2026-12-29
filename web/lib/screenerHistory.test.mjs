// Lịch sử bộ lọc và bản đồ của trang Lọc cổ phiếu (docs/screener.md): giải nén, mã mới khớp, bộ quy tắc, vùng khoanh, nhãn.
import assert from "node:assert/strict";
import { test } from "node:test";
import { FIELDS, axisTicks, matches, needsRules, normalizeFilters, passes, regionCond, withRanges } from "./screener.ts";
import { comparable, compareSessions, countMatches, placeLabels, unpackHistory } from "./screenerHistory.ts";

const DATA = {
  symbols: ["AAA", "BBB", "CCC"], exchange: ["HOSE", null, "HNX"], sector: ["bank", "other", "steel"], words: ["Markup", "confirmed", "Spring", "SOS"],
  sessions: [
    { as_of: "2026-12-23", rules: null, at: [0, 1], cols: { value20: [5, 9], rs60: [-1, 3], stage_group: [0, 0], stage_status: [1, null], phase: [null, null] }, events: [[], [[3, 0, 0]]] },
    { as_of: "2026-12-24", rules: 1, at: [0, 1, 2], cols: { value20: [5, 9, 20], rs60: [2, -4, 8], stage_group: [0, 0, 0], stage_status: [1, null, 1], phase: [null, null, null] }, events: [[[2, 4, 1]], [], []] },
  ],
};
const F = (...conds) => normalizeFilters({ v: 2, conds });
const by = (f) => (r) => matches(r, f);

test("giải nén lịch sử thành dòng lọc được", () => {
  const [old, now] = unpackHistory(DATA, new Set(["BBB"]));
  assert.deepEqual([old.asOf, old.rules, now.rules, old.rows.length, now.rows.length], ["2026-12-23", null, 1, 2, 3]);
  assert.deepEqual(now.rows[0], {
    symbol: "AAA", held: false, exchange: "HOSE", sector: "bank", events: [{ kind: "Spring", ago: 4, status: "confirmed" }],
    value20: 5, rs60: 2, stage_group: "Markup", stage_status: "confirmed", phase: null,
  });
  assert.deepEqual([old.rows[1].held, old.rows[1].stage_status, old.rows[1].events[0].status], [true, null, "potential"]);
  assert.equal(countMatches(now.rows, by(F({ id: "event", in: ["Spring"], within: 5, confirmed: true }))), 1);
  assert.equal(countMatches(old.rows, by(F({ id: "event", in: [], within: 5, confirmed: true }))), 0);
});

test("mã mới khớp chỉ tính mã có trong cả hai lượt quét", () => {
  const [old, now] = unpackHistory(DATA, new Set());
  // CCC khớp nhưng phiên trước chưa quét mã này: không phải mã mới khớp
  assert.deepEqual(compareSessions(now.rows, old.rows, by(F({ id: "rs60", min: 0 }))), { entered: ["AAA"], left: ["BBB"] });
  assert.deepEqual(compareSessions(now.rows, now.rows, by(F({ id: "rs60", min: 0 }))), { entered: [], left: [] });
});

test("bộ lọc có điều kiện Wyckoff chỉ so hai phiên cùng bộ quy tắc", () => {
  assert.equal(needsRules(F({ id: "rs60", min: 0 }, { id: "stage_group", in: [] })), false);          // chưa chọn giai đoạn nào
  assert.equal(needsRules(F({ id: "stage_group", in: ["Markup"] })), true);
  assert.equal(needsRules(F({ id: "event", in: [], within: 5 })), true);
  const s = (rules, ltsr = null) => ({ rules, ltsr });
  assert.deepEqual([comparable(s(1, 1), s(1, 1), true, true), comparable(s(1), s(1, 1), true, true), comparable(s(1, 1), s(1, 2), true, true), comparable(s(1), s(1, 1), true)], [true, false, false, true]);
  assert.deepEqual([comparable(s(1), s(1), true), comparable(s(1), s(2), true), comparable(s(null), s(null), true), comparable(s(null), s(2), false)], [true, false, false, true]);
});

test("vạch trục trong khoảng vẽ, đủ thưa", () => {
  for (const [id, f] of Object.entries(FIELDS)) {
    if (f.type !== "range") continue;
    const t = axisTicks(f);
    assert.ok(t.length >= 3 && t.length <= 9 && t[0] >= f.domain[0] - 1e-9 && t.at(-1) <= f.domain[1] + 1e-9, `${id}: ${t}`);
    if (f.zero) assert.ok(t.includes(0), id);
  }
  assert.deepEqual(axisTicks(FIELDS.rs60), [-40, -20, 0, 20, 40]);
  assert.deepEqual(axisTicks(FIELDS.value20), [0.01, 0.1, 1, 10, 100, 1000]);
});

test("vùng khoanh: chạm mép là không giới hạn, thay điều kiện cũ tại chỗ", () => {
  assert.deepEqual(regionCond("rs60", 0.5, 0.75), { id: "rs60", min: 0, max: 25 });
  assert.deepEqual(regionCond("rs60", 0.5, 1), { id: "rs60", min: 0, max: null });
  assert.deepEqual(regionCond("value20", 0, 0.4), { id: "value20", min: null, max: 1 });
  const f = F({ id: "rs60", min: 5 }, { id: "stage_group", in: ["Markup"] });
  const next = withRanges(f, [regionCond("rs60", 0, 0.5), regionCond("sma_fast_pct", 0.5, 1)]);
  assert.deepEqual(next.conds.map((c) => c.id), ["rs60", "stage_group", "sma_fast_pct"]);
  assert.deepEqual(next.conds[0], { id: "rs60", min: null, max: 0 });
  assert.deepEqual(withRanges(f, [regionCond("rs60", 0, 1)]).conds.map((c) => c.id), ["stage_group"]);
  assert.ok(passes({ rs60: 80 }, regionCond("rs60", 0.5, 1)));                                        // ngoài khoảng vẽ, nằm ở mép
});

test("nhãn mã trên bản đồ không đè nhau, không tràn phải", () => {
  const p = (symbol, x, y, r = 5) => ({ symbol, x, y, r });
  const got = placeLabels([p("AAA", 10, 50), p("BBB", 14, 52), p("CCC", 190, 50), p("DDD", 10, 90)], 200);
  assert.deepEqual(got.map((l) => l.symbol), ["AAA", "DDD"]);
  assert.deepEqual(got[0], { symbol: "AAA", x: 18, y: 54 });
  assert.equal(placeLabels(Array.from({ length: 50 }, (_, i) => p(`M${i}`, 10, i * 30)), 200).length, 26);
  assert.deepEqual(placeLabels([p("LON", 60, 50, 12), p("AAA", 30, 50)], 200).map((l) => l.symbol), ["LON"]);
});
