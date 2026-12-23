// Test luật và bộ doanh nghiệp của trò Cân Định Giá (#103). Chạy: `npm run test:unit`.
import assert from "node:assert/strict";
import { test } from "node:test";
import { CASES, METRIC_KEYS, MIN_OPEN, ROUNDS, SEEDS_PER_SPROUT, SPROUTS, goodRun, pickRun, pullOf, sproutsLeft, truthOf, verdictOf } from "./games/valuationCases.ts";

const LOWER_IS_CHEAPER = { pe: true, pb: true, growth: false, roe: false, debt: true, cash: false };

test("quả cân kéo đúng bên theo số so với ngành", () => {
  assert.equal(new Set(CASES.map((c) => c.id)).size, CASES.length);
  for (const c of CASES) {
    for (const k of METRIC_KEYS) {
      const { value, industry, w } = c.metrics[k];
      const at = `${c.id}.${k}`;
      assert.ok(Number.isInteger(w) && Math.abs(w) <= 4, at);
      if (value === industry) assert.equal(w, 0, at);
      if (w) assert.equal(Math.sign(w), Math.sign(value - industry) * (LOWER_IS_CHEAPER[k] ? -1 : 1), at);
    }
    for (const k of c.hollow) assert.ok(c.metrics[k].w !== 0, `${c.id}: quả rỗng ${k} phải trông nặng`);
  }
});

test("đủ ba đáp án, có quả rỗng ruột làm đổi hẳn kết luận", () => {
  const n = { UNDERVALUED: 0, FAIR: 0, OVERVALUED: 0 };
  for (const c of CASES) n[truthOf(c)] += 1;
  for (const v of Object.values(n)) assert.ok(v >= CASES.length / 4, JSON.stringify(n));
  const flips = CASES.filter((c) => c.hollow.length && verdictOf(pullOf(c, METRIC_KEYS)) !== truthOf(c));
  assert.ok(flips.length >= 4);
});

test("lời khách, bài học không khuyến nghị mua bán", () => {
  for (const c of CASES) for (const w of ["nên mua", "nên bán", "khuyến nghị"]) assert.ok(!`${c.pitch} ${c.lesson}`.toLowerCase().includes(w), c.id);
});

test("ba quả đầu miễn phí, từ quả thứ tư mỗi quả mất một mầm", () => {
  assert.deepEqual([3, 4, 5, 6].map(sproutsLeft), [5, 4, 3, 2]);
});

test("lượt mới có quả rỗng, nhiều đáp án và ưu tiên khách chưa gặp", () => {
  for (let i = 0; i < 300; i += 1) assert.ok(goodRun(pickRun([])));
  let seen = [];
  const first = new Set();
  for (let r = 0; r < 4; r += 1) {
    const run = pickRun(seen);
    assert.equal(new Set(run.map((c) => c.id)).size, ROUNDS);
    assert.ok(goodRun(run));
    run.forEach((c) => first.add(c.id));
    seen = [...seen.filter((x) => !run.some((c) => c.id === x)), ...run.map((c) => c.id)];
  }
  assert.ok(first.size >= 17, `4 lượt đầu chỉ gặp ${first.size} khách`);
  assert.ok(goodRun(pickRun(CASES.map((c) => c.id))));
});

/** Đúng bao nhiêu phần trăm và được mấy Hạt Mầm mỗi khách, trung bình trên mọi cách chọn `n` quả. */
function rate(n, { hammer = false, pick } = {}) {
  let hits = 0, seeds = 0, total = 0;
  for (const c of CASES) {
    for (let mask = 0; mask < 64; mask += 1) {
      const on = METRIC_KEYS.filter((_, i) => mask & (1 << i));
      if (on.length !== n) continue;
      const v = pick ?? verdictOf(pullOf(c, on, hammer ? c.hollow : []));
      total += 1;
      if (v === truthOf(c)) { hits += 1; seeds += sproutsLeft(n) * SEEDS_PER_SPROUT; }
    }
  }
  return { hit: hits / total, seeds: seeds / total };
}

test("cân bằng: đọc kỹ và dùng búa hơn chốt bừa, mở hết không lời hơn chốt sớm", () => {
  const blind = rate(MIN_OPEN), sharp = rate(MIN_OPEN, { hammer: true });
  assert.ok(sharp.seeds > blind.seeds + 0.8, `${sharp.seeds} ${blind.seeds}`);
  assert.equal(rate(6, { hammer: true }).hit, 1);
  assert.ok(rate(6, { hammer: true }).seeds < sharp.seeds);
  for (const v of ["UNDERVALUED", "FAIR", "OVERVALUED"]) assert.ok(rate(MIN_OPEN, { pick: v }).seeds < blind.seeds - 1, v);
  assert.equal(SPROUTS * SEEDS_PER_SPROUT, 10);
});
