// Test luật và độ cân bằng của trò Thống Đốc Ngân Hàng (#103). Chạy: `npm run test:unit`.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  CRISES, EVENTS, FALLBACK, MIN_WINS, NO_PLAN, NOTCHES, QUARTERS, RANDOM_RATE, advise, allCalm, angryOne, applyPlan, canPlan, countWins, hit, pickEvents, soak, startState,
} from "./games/governorEvents.ts";

test("lãi suất đổi giá đô la ngay, việc làm và giá cả quý sau mới ngấm", () => {
  const s = startState(4.5);
  const now = applyPlan(s, { ...NO_PLAN, notch: 1 });
  assert.deepEqual(now.levels, [0, 0, -1]);
  assert.equal(now.rate, 5);
  const later = soak(now);
  assert.deepEqual(later.levels, [-1, -1, -1]);
  assert.equal(later.pending, 0);
  assert.deepEqual(soak(later).levels, [-1, -1, -1], "chỉ ngấm một lần");
});

test("bán, mua đô la và trấn an có giới hạn", () => {
  const s = { ...startState(4.5), levels: [0, 3, 2] };
  assert.deepEqual(applyPlan(s, { notch: 0, dollar: -1, calm: 1 }).levels, [0, 2, 1]);
  assert.ok(!canPlan({ ...s, reserve: 0 }, { ...NO_PLAN, dollar: -1 }));
  assert.ok(!canPlan({ ...s, reserve: 5 }, { ...NO_PLAN, dollar: 1 }));
  assert.ok(!canPlan({ ...s, calm: 0 }, { ...NO_PLAN, calm: 1 }));
  assert.ok(!canPlan(s, { ...NO_PLAN, calm: 0 }), "người đang ở giữa thì không cần trấn an");
  assert.ok(!canPlan({ ...s, rate: 1 }, { ...NO_PLAN, notch: -2 }), "lãi suất không về 0");
});

test("mức không vượt ±4, lệch nhiều tự hồi một mức", () => {
  const s = { ...startState(4.5), levels: [3, -4, 1] };
  assert.deepEqual(hit(s, [2, -1, 0]).levels, [4, -4, 1]);
  assert.equal(angryOne(hit(s, [0, 1, 0]).levels), -1);
  assert.deepEqual(soak(s).levels, [2, -3, 1]);
});

test("kịch bản lịch sử và bộ dự phòng đều giữ yên được đủ sáu quý", () => {
  for (const c of Object.values(CRISES)) {
    assert.equal(c.events.length, QUARTERS);
    assert.ok(c.events.every((e) => e.when && e.fact));
    assert.ok(countWins(c.events.map((e) => e.shock), c.rate) >= MIN_WINS, c.id);
  }
  assert.ok(countWins(FALLBACK.map((id) => EVENTS.find((e) => e.id === id).shock)) >= MIN_WINS);
});

const misery = (l) => l.reduce((s, x) => s + (Math.abs(x) > 1 ? 4 + x * x : Math.abs(x) * 0.3), 0);
/** Biết lo trước: tính quý này và hướng (không biết độ mạnh) của tin đồn quý sau */
function planner(s, rumor) {
  let best = NO_PLAN, low = Infinity;
  for (const notch of NOTCHES) for (const dollar of [-1, 0, 1]) for (const calm of [-1, 0, 1, 2]) {
    const p = { notch, dollar, calm };
    if (!canPlan(s, p)) continue;
    const after = applyPlan(s, p);
    let v = misery(after.levels) * 1.2 + (calm >= 0 ? 1.2 : 0) + Math.abs(after.reserve - 2) * 0.25;
    if (rumor) v += misery(hit(soak(after), rumor.map((x) => Math.sign(x) * 1.5)).levels.map((x, i) => (i === 2 ? Math.sign(x) * Math.max(0, Math.abs(x) - 2) : x)));
    if (v < low) [best, low] = [p, v];
  }
  return best;
}
const reactor = (s) => ({ ...NO_PLAN, notch: Math.max(-2, Math.min(2, Math.round((s.levels[0] + s.levels[1]) / 2))) });

function play(events, choose) {
  let s = startState(RANDOM_RATE), calm = 0;
  for (let i = 0; i < events.length; i += 1) {
    s = hit(soak(s), events[i].shock);
    const p = choose(s, events[i + 1]?.shock);
    s = applyPlan(s, canPlan(s, p) ? p : NO_PLAN);
    if (angryOne(s.levels) >= 0) break;
    calm += allCalm(s.levels);
  }
  return calm;
}

test("lo trước hơn hẳn phản xạ và ngồi yên", () => {
  const runs = Array.from({ length: 400 }, () => pickEvents());
  for (const r of runs) assert.equal(new Set(r.map((e) => e.id)).size, QUARTERS);
  const avg = (f) => runs.reduce((n, r) => n + play(r, f), 0) / runs.length;
  const plan = avg(planner), react = avg(reactor), hold = avg(() => NO_PLAN);
  assert.ok(plan >= 5.3, `lo trước ${plan}`);
  assert.ok(react <= 2.2, `phản xạ ${react}`);
  assert.ok(hold >= 1.2 && hold <= 2.4, `ngồi yên ${hold}`);
});

test("ưu tiên tin chưa gặp khi còn giải được", () => {
  const seen = EVENTS.slice(0, 3).map((e) => e.id);
  const kept = Array.from({ length: 60 }, () => pickEvents(seen)).filter((r) => r.every((e) => !seen.includes(e.id))).length;
  assert.ok(kept >= 50, String(kept));
});

test("chữ trong tin không khuyến nghị mua bán", () => {
  const all = [...EVENTS, ...Object.values(CRISES).flatMap((c) => c.events)];
  for (const e of all) assert.doesNotMatch(`${e.title} ${e.note} ${e.fact ?? ""}`, /nên mua|nên bán|khuyến nghị|cổ phiếu/i);
});

/** Đi hết ván theo hệ thống; mỗi quý kiểm số quý yên nó hứa */
function followAdvice(events, rate) {
  let s = startState(rate), calm = 0;
  const promised = [];
  for (let i = 0; i < events.length; i += 1) {
    s = hit(soak(s), events[i].shock);
    const a = advise(s, events.slice(i).map((e) => e.shock), NO_PLAN);
    assert.ok(canPlan(s, a.plan) && a.yours <= a.best);
    promised.push(calm + a.best);
    s = applyPlan(s, a.plan);
    calm += allCalm(s.levels);
  }
  return { calm, promised };
}

test("đi theo hệ thống luôn giữ yên đủ sáu quý, đúng như đã hứa", () => {
  const runs = [...Object.values(CRISES).map((c) => [c.events, c.rate]), ...Array.from({ length: 25 }, () => [pickEvents(), RANDOM_RATE])];
  for (const [events, rate] of runs) {
    const { calm, promised } = followAdvice(events, rate);
    assert.equal(calm, QUARTERS);
    assert.ok(promised.every((n) => n === QUARTERS));
  }
});

test("lời khuyên quý cuối chọn việc nhẹ nhất đủ để cả ba cùng yên", () => {
  const at = (levels) => ({ ...startState(4.5), levels });
  assert.deepEqual(advise(at([0, 1, -1]), [[0, 0, 0]], { notch: 2, dollar: 0, calm: -1 }), { plan: NO_PLAN, best: 1, yours: 0 });
  assert.deepEqual(advise(at([0, 2, 0]), [[0, 0, 0]], NO_PLAN).plan, { notch: 0, dollar: 0, calm: 1 });
  assert.equal(advise(at([3, -3, 3]), [[0, 0, 0]], NO_PLAN).best, 0);
});
