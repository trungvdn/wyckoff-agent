// Bộ lọc ở trình duyệt và ở server (wyckoff/scan_filter.py) phải ra cùng kết quả: cả hai chạy trên fixtures/screener-filters.json,
// phía server ở tests/test_scan_filter.py. Thêm hay đổi điều kiện thì sửa cả hai bên và file dữ liệu này.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { FIELDS, matches, needsRules, normalizeFilters } from "./screener.ts";

const { ctx, fields, rows, cases } = JSON.parse(readFileSync(new URL("./fixtures/screener-filters.json", import.meta.url), "utf8"));

test("danh sách điều kiện và giá trị chọn được khớp file dữ liệu chung", () => {
  const now = Object.entries(FIELDS).map(([id, f]) => ({
    id, type: f.type, rules: ["wyckoff", "event", "pattern"].includes(f.group),
    options: f.type === "set" ? f.options.map((o) => o.id) : f.type === "event" ? f.sides.flatMap((s) => s.options.map((o) => o.id)) : [],
  }));
  assert.deepEqual(now, fields);
});

for (const c of cases) {
  test(`bộ lọc: ${c.name}`, () => {
    const f = normalizeFilters(c.filters);
    assert.deepEqual(f.conds, c.conds);
    assert.equal(needsRules(f), c.needs_rules);
    const mine = { watched: new Set(ctx.watched) };
    assert.deepEqual(rows.filter((r) => matches({ ...r, held: ctx.held.includes(r.symbol) }, f, mine)).map((r) => r.symbol), c.matches);
  });
}
