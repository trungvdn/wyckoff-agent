// Luật lọc của trang Lọc cổ phiếu (docs/screener.md): chuyển bộ lọc cũ, phễu, link chia sẻ, phân bố, sắp xếp.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  EMPTY_FILTERS, FIELDS, FIELD_IDS, PRESETS, addCond, canon, decodeFilters, encodeFilters, funnel, hasHnx, histogram, hnxToHose, isActive, matches, newCond, niceValue,
  normalizeFilters, numValue, parseNumber, passes, replaceCond, scaleOf, sortRows,
} from "./screener.ts";

const row = (symbol, over = {}) => ({
  symbol, as_of: "2026-12-24", close: 20, day_pct: 0, stage: "Markup", stage_group: "Markup", stage_status: "confirmed", phase: "E", phase_title: "Pha E",
  phase_since: null, phase_age: 10, confidence: "trung bình", confidence_rank: 2, events: [], confirm_pct: null, invalidate_pct: null, invalidate_breached: false,
  range_pos: null, sma_fast_pct: 0, sma_slow_pct: 0, value20: 10, vol20: 1e6, vol_ratio: 1, ret20: 0, ret60: 0, rs20: 0, rs60: 0, high52_pct: -5, held: false,
  name: null, exchange: "HOSE", sector: "bank", cap: null, turnover_pct: null, low52: null, high52: null, spark: [], ...over,
});
const names = (rows) => rows.map((r) => r.symbol).join(" ");

/** Đúng luật lọc của bản trước (lib/screener.ts trước 25/12/2026), để chắc bộ lọc đã lưu cho cùng danh sách mã. */
function legacyMatches(r, f) {
  if (f.stages.length && !f.stages.includes(r.stage_group)) return false;
  if (f.statuses.length && !(r.stage_status && f.statuses.includes(r.stage_status))) return false;
  if (f.phases.length && !(r.phase && f.phases.includes(r.phase))) return false;
  if (f.minConfidence > 0 && r.confidence_rank < f.minConfidence) return false;
  if (f.event && !r.events.some((e) => e.ago <= f.eventWithin && (f.event === "*" || e.kind === f.event))) return false;
  if (f.phaseChangedWithin != null && (r.phase_age == null || r.phase_age > f.phaseChangedWithin)) return false;
  for (const [k, c] of Object.entries(f.num)) {
    const x = k === "invalidate_gap" ? (r.invalidate_pct == null ? null : -r.invalidate_pct) : r[k];
    if (c && (x == null || (c.op === ">=" ? x < c.value : x > c.value))) return false;
  }
  return !(f.excludeHeld && r.held);
}
const LEGACY = { stages: [], statuses: [], phases: [], minConfidence: 0, event: null, eventWithin: 10, phaseChangedWithin: null, num: {}, excludeHeld: false };

test("bộ lọc đã lưu kiểu cũ cho đúng danh sách mã như trước", () => {
  const pick = (xs, i) => xs[i % xs.length];
  const rows = Array.from({ length: 420 }, (_, i) => row(`M${i}`, {
    stage_group: pick(["Accumulation", "Markup", "Distribution", "unclear"], i), stage_status: pick(["confirmed", "developing", null], i), phase: pick(["A", "C", "E", "invalid", null], i),
    confidence_rank: i % 4, phase_age: pick([null, 2, 5, 30], i), invalidate_pct: pick([null, -4, 3, -12], i), confirm_pct: pick([null, 2, 9], i), value20: i / 10, close: (i % 50) + 1,
    rs60: (i % 21) - 10, held: i % 7 === 0, events: i % 3 ? [{ kind: pick(["Spring", "SOS", "UT"], i), date: "2026-12-20", status: "potential", ago: i % 15 }] : [],
  }));
  const cases = [
    {}, { stages: ["Markup"], num: { value20: { op: ">=", value: 10 } } }, { stages: ["Accumulation"] }, { minConfidence: 2 }, { event: "*", eventWithin: 5 },
    { event: "Spring", eventWithin: 12, phaseChangedWithin: 5 }, { phases: ["C", "invalid"], excludeHeld: true }, { statuses: ["developing"], num: { invalidate_gap: { op: ">=", value: 0 } } },
    { num: { confirm_pct: { op: "<=", value: 5 }, close: { op: "<=", value: 25 }, rs60: { op: ">=", value: -3 } } },
  ];
  for (const c of cases) {
    const old = { ...LEGACY, ...c };
    const next = normalizeFilters(old);
    assert.equal(names(rows.filter((r) => matches(r, next))), names(rows.filter((r) => legacyMatches(r, old))), JSON.stringify(c));
    assert.deepEqual(normalizeFilters(JSON.parse(JSON.stringify(next))), next);
  }
});

test("bộ lọc hỏng hoặc lạ: giữ phần hợp lệ, không lỗi", () => {
  for (const raw of [null, 5, "x", [], {}, { conds: "x" }, { num: { value20: { op: "?", value: 1 }, la: { op: ">=", value: 1 } }, stages: ["Lạ"] }]) assert.deepEqual(normalizeFilters(raw), EMPTY_FILTERS);
  assert.deepEqual(normalizeFilters({ v: 2, conds: [null, { id: "__proto__" }, { id: "toString" }, { id: "rs60", min: "5", max: Infinity }, { id: "rs60", min: 1 }, { id: "phase", in: ["A", "Z", "A"] }] }).conds,
    [{ id: "rs60", min: null, max: null }, { id: "phase", in: ["A"] }]);
  assert.deepEqual(normalizeFilters({ conds: [{ id: "event", in: ["Spring", "x"], within: 999 }] }).conds, [{ id: "event", in: ["Spring"], within: 60, confirmed: false }]);
});

test("link chia sẻ mở lại đúng điều kiện", () => {
  const f = { v: 2, conds: [
    { id: "value20", min: 2.5, max: null }, { id: "rs60", min: -10, max: 30 }, { id: "stage_group", in: ["Re-accumulation", "Markup"] }, { id: "event", in: ["SOS nội bộ", "AR(d)"], within: 5, confirmed: true },
    { id: "sector", in: ["bank", "steel"] }, { id: "watched" }, { id: "not_held" },
  ] };
  assert.deepEqual(decodeFilters(encodeFilters(f)), f);
  for (const p of PRESETS) assert.equal(canon(decodeFilters(encodeFilters(p.filters))), canon(p.filters));
  assert.equal(encodeFilters({ v: 2, conds: [{ id: "event", in: [], within: 10, confirmed: false }, newCond("cap")] }), "event:@10");
  assert.deepEqual(decodeFilters("event:@10").conds, [{ id: "event", in: [], within: 10, confirmed: false }]);
  assert.deepEqual(decodeFilters("rs60:abc..;;x:1;constructor:1;value20"), { v: 2, conds: [{ id: "rs60", min: null, max: null }, { id: "value20", min: null, max: null }] });
});

test("phễu: mỗi bước lọc tiếp phần còn lại, điều kiện trống không loại mã nào", () => {
  const rows = [row("A", { value20: 1 }), row("B", { value20: 9, rs60: 5 }), row("C", { value20: 9, rs60: null }), row("D", { value20: 9, rs60: -1, held: true })];
  const f = { v: 2, conds: [{ id: "value20", min: 5, max: null }, newCond("cap"), { id: "rs60", min: -2, max: null }, { id: "watched" }, { id: "not_held" }] };
  const { steps, rows: out } = funnel(rows, f, { watched: new Set(["B", "D"]) });
  assert.deepEqual(steps.map((s) => [s.input.length, s.output.length]), [[4, 3], [3, 3], [3, 2], [2, 2], [2, 1]]);
  assert.equal(names(out), "B");
  assert.equal(names(funnel(rows, { v: 2, conds: [{ id: "watched" }] }).rows), "A B C D");   // chưa tải được danh sách theo dõi: chưa áp dụng
  assert.equal(FIELD_IDS.filter((id) => FIELDS[id].type === "range" || FIELDS[id].type === "set").some((id) => isActive(newCond(id))), false);
});

test("sửa điều kiện giữ thứ tự, so sánh hai bộ không tính thứ tự và phần trống", () => {
  const a = addCond(addCond(EMPTY_FILTERS, "rs60"), "phase");
  assert.equal(addCond(a, "rs60"), a);
  assert.equal(canon(a), canon(EMPTY_FILTERS));
  const b = replaceCond(replaceCond(a, { id: "phase", in: ["B", "A"] }), { id: "rs60", min: 0, max: null });
  assert.deepEqual(b.conds.map((c) => c.id), ["rs60", "phase"]);
  assert.equal(canon(b), canon({ v: 2, conds: [{ id: "phase", in: ["A", "B"] }, { id: "rs60", min: 0, max: null }] }));
});

test("sự kiện: số phiên, đã xác nhận", () => {
  const r = row("A", { events: [{ kind: "Spring", date: "", status: "potential", ago: 3 }, { kind: "SOS", date: "", status: "confirmed", ago: 8 }] });
  const ev = (over) => passes(r, { id: "event", in: [], within: 10, confirmed: false, ...over });
  assert.deepEqual([ev({ in: ["Spring"], within: 3 }), ev({ in: ["Spring"], within: 2 }), ev({ in: ["Spring"], confirmed: true }), ev({ confirmed: true }), ev({ confirmed: true, within: 7 }), ev({ in: ["UT", "SOS"] })],
    [true, false, false, true, false, true]);
});

test("biểu đồ phân bố và mức kéo", () => {
  const rows = [0.001, 0.5, 5, 50, 5000].map((v, i) => row(`M${i}`, { value20: v, cap: i ? null : 100 }));
  const h = histogram(rows, { id: "value20", min: 5, max: null });
  assert.deepEqual([h.bins.reduce((s, b) => s + b.n, 0), h.bins.reduce((s, b) => s + b.inside, 0), h.missing, h.median], [5, 3, 0, 5]);
  assert.deepEqual([h.bins[0].n, h.bins.at(-1).n], [1, 1]);                                  // ngoài khoảng vẽ dồn vào hai đầu
  assert.equal(histogram(rows, { id: "cap", min: null, max: null }).missing, 4);
  for (const id of FIELD_IDS.filter((x) => FIELDS[x].type === "range")) {
    const s = scaleOf(FIELDS[id]);
    for (const p of [0.1, 0.5, 0.9]) {
      assert.ok(Math.abs(s.pos(s.value(p)) - p) < 1e-9, id);
      assert.ok(Math.abs(s.pos(niceValue(FIELDS[id], s.value(p))) - p) < 0.03, id);          // làm tròn không làm núm kéo nhảy xa
    }
  }
  assert.equal(niceValue(FIELDS.value20, 5.234), 5.2);
  assert.equal(Object.is(niceValue(FIELDS.rs60, -0.1), 0), true);
  assert.equal(numValue(row("A", { invalidate_pct: -4 }), "invalidate_gap"), 4);
});

test("ô nhập số kiểu Việt Nam", () => {
  assert.deepEqual(["", " 5 ", "-2,5", "−3", "1.234,5", "10.000", "10.5", "0.500", "abc", "1,2,3", "-"].map(parseNumber), [null, 5, -2.5, -3, 1234.5, 10000, 10.5, 0.5, undefined, undefined, undefined]);
});

test("sắp xếp: giá trị trống luôn cuối, bằng nhau thì theo mã", () => {
  const rows = [row("C", { rs60: 1, sector: "steel" }), row("A", { rs60: null }), row("B", { rs60: 3 }), row("D", { rs60: 1, stage_group: "Accumulation" })];
  assert.equal(names(sortRows(rows, { key: "rs60", dir: -1 })), "B C D A");
  assert.equal(names(sortRows(rows, { key: "rs60", dir: 1 })), "C D B A");
  assert.equal(names(sortRows(rows, { key: "sector", dir: 1 }, new Map([["bank", "Ngân hàng"], ["steel", "Thép"]]))), "A B D C");
  assert.equal(names(sortRows(rows, { key: "stage_group", dir: 1 })), "D A B C");
});

test("bộ lọc cũ chọn sàn HNX giữ nguyên, đổi sang HOSE bằng tay", () => {
  // Từ 28/12/2026 cổ phiếu HNX giao dịch ở HOSE: HNX không hiện để chọn mới nhưng bộ lọc đã lưu và link cũ vẫn đọc được
  const f = decodeFilters("exchange:HNX;value20:5..");
  const c = f.conds[0];
  assert.deepEqual(c, { id: "exchange", in: ["HNX"] });
  assert.equal(encodeFilters(f), "exchange:HNX;value20:5..");
  assert.deepEqual(normalizeFilters({ v: 2, conds: [{ id: "exchange", in: ["UPCOM", "HNX"] }] }).conds, [{ id: "exchange", in: ["UPCOM", "HNX"] }]);
  assert.deepEqual(FIELDS.exchange.options.filter((o) => !o.retired).map((o) => o.id), ["HOSE", "UPCOM"]);
  assert.ok(hasHnx(c) && !hasHnx(f.conds[1]) && !hasHnx({ id: "exchange", in: ["HOSE"] }));
  assert.equal(names([row("SHS")].filter((r) => matches(r, f))), "");
  assert.equal(names([row("SHS")].filter((r) => matches(r, replaceCond(f, hnxToHose(c))))), "SHS");
  assert.deepEqual(hnxToHose({ id: "exchange", in: ["HOSE", "HNX", "UPCOM"] }).in, ["HOSE", "UPCOM"]);
});
