// Test luật và bộ sinh biểu đồ của trò Thám tử Composite Man (#103). Chạy: `npm run test:unit`.
import assert from "node:assert/strict";
import { test } from "node:test";
import { CASES, MAX_SEEDS, RUN, STEPS, hitsOf, isHit, makeCase, pickRun, rankOf, reasonOf, seedsOf, volumeRatio } from "./games/compositeCases.ts";

const SEEDS = 200;
const dec1 = (x) => String(Math.round(x * 10) / 10).replace(".", ",");
const cases = CASES.flatMap((c) => Array.from({ length: SEEDS }, (_, i) => makeCase(c.id, i + 1)));
const at = (c) => `CM-0${c.id} hạt giống ${c.seed}`;
/** Tỷ lệ đúng của một mẹo chọn bừa ở từng bước (chỉ xét nến thật) */
const trick = (better) => STEPS.map((_, s) => cases.filter((c) => {
  const real = c.steps[s].at.filter((i) => i >= 0);
  return real.reduce((p, q) => (better(c.bars[q], c.bars[p]) ? q : p)) === c.steps[s].truth;
}).length / cases.length);

test("cùng kịch bản và hạt giống luôn ra cùng một biểu đồ", () => {
  assert.deepEqual(makeCase(3, 77), makeCase(3, 77));
  assert.notDeepEqual(makeCase(3, 77).bars, makeCase(3, 78).bars);
});

test("nến hợp lệ, không phiên nào vượt biên độ 7%", () => {
  for (const c of cases) {
    c.bars.forEach((x, i) => {
      assert.ok(x.h >= Math.max(x.o, x.c) && x.l <= Math.min(x.o, x.c) && x.v > 0, at(c));
      if (i) assert.ok(x.h / c.bars[i - 1].c <= 1.0705 && x.l / c.bars[i - 1].c >= 0.9295, at(c));
    });
  }
});

test("mỗi bước ba lựa chọn khác nhau, có đáp án, không hỏi về nến chưa hiện", () => {
  for (const c of cases) {
    const [sc, ar, st, spring] = c.steps.map((s) => s.truth);
    assert.ok(sc < ar && ar < st && (spring === -1 || st < spring), at(c));
    c.steps.forEach((s, k) => {
      const real = s.at.filter((i) => i >= 0);
      assert.equal(new Set(s.at).size, 3, at(c));
      assert.ok(s.at.includes(s.truth) && real.every((i) => i <= s.stop) && s.stop < c.bars.length, at(c));
      assert.deepEqual(real, [...real].sort((p, q) => p - q), at(c));
      if (k) assert.ok(s.stop > c.steps[k - 1].stop && real.every((i) => i > c.steps[k - 1].truth), at(c));
    });
    assert.equal(c.steps[3].at[2], -1, at(c));
  }
});

test("đáp án đạt định nghĩa SC, AR, ST, Spring", () => {
  for (const c of cases) {
    const [SC, AR, ST] = c.steps.map((s) => c.bars[s.truth]);
    const [sc, , st, spring] = c.steps.map((s) => s.truth);
    assert.ok(volumeRatio(c.bars, sc) >= 2 && SC.c >= SC.l * 1.012, at(c));
    assert.equal(Math.max(...c.bars.slice(sc, c.steps[1].stop + 1).map((x) => x.h)), AR.h, at(c));
    assert.ok(ST.v <= 0.7 * SC.v && ST.l <= c.support * 1.0165 && ST.h - ST.l < SC.h - SC.l, at(c));
    const after = c.bars.slice(st + 1, c.steps[3].stop + 1);
    if (spring >= 0) {
      assert.ok(c.bars[spring].l < c.support * 0.985, at(c));
      assert.ok(c.bars.slice(spring, spring + 3).some((x) => x.c > c.support), at(c));
    } else if (c.id === 7) assert.ok(after.every((x) => x.l >= c.support), at(c));
    else assert.ok(c.bars.slice(-3).every((x) => x.c < c.support), at(c));
  }
});

test("lời giải của mọi lựa chọn đều có, không lẫn số hỏng", () => {
  for (const c of cases) {
    c.steps.forEach((s, k) => s.at.forEach((i) => {
      const text = reasonOf(c, k, i, dec1);
      assert.ok(text.length > 20 && !/undefined|NaN|Infinity/.test(text), `${at(c)}: ${text}`);
    }));
  }
});

test("không mẹo chọn bừa nào phá được trò, trừ AR vốn là đỉnh nhịp hồi", () => {
  const widest = trick((p, q) => p.h - p.l > q.h - q.l), loudest = trick((p, q) => p.v > q.v), lowest = trick((p, q) => p.l < q.l);
  assert.ok(widest[0] < 0.7 && loudest[0] < 0.7, `SC: ${widest[0]}, ${loudest[0]}`);
  assert.ok(loudest[2] < 0.6 && lowest[2] < 0.8, `ST: ${loudest[2]}, ${lowest[2]}`);
  assert.ok(loudest[3] < 0.85 && lowest[3] < 0.85, `Spring: ${loudest[3]}, ${lowest[3]}`);
  // Vị trí đáp án không nghiêng hẳn về một số
  STEPS.forEach((_, s) => [0, 1, 2].forEach((j) => {
    const share = cases.filter((c) => c.steps[s].at[j] === c.steps[s].truth).length / cases.length;
    assert.ok(share > 0.12 && share < 0.55, `${STEPS[s]} vị trí ${j + 1}: ${share}`);
  }));
});

test("mỗi ván năm vụ khác nhau, một hoặc hai vụ không có Spring", () => {
  for (let i = 0; i < 1000; i++) {
    const ids = pickRun().map((x) => x.id);
    assert.equal(new Set(ids).size, RUN);
    assert.ok([1, 2].includes(ids.filter((id) => id === 6 || id === 7).length));
  }
});

test("mỗi dấu đúng 2 Hạt Mầm, đủ bốn dấu thêm 2, hết giờ không được gì", () => {
  const c = makeCase(1, 5);
  const right = c.steps.map((s) => s.at.indexOf(s.truth));
  assert.equal(seedsOf(c, right), 10);
  assert.equal(MAX_SEEDS, 50);
  const wrong = [(right[0] + 1) % 3, ...right.slice(1)];
  assert.equal(hitsOf(c, wrong), 3);
  assert.equal(seedsOf(c, wrong), 6);
  assert.equal(seedsOf(c, [-1, -1, -1, -1]), 0);
  assert.equal(seedsOf(c, []), 0);
  // Vụ không có Spring: chọn "Chưa có Spring" là đúng, hết giờ thì không
  const none = makeCase(7, 5);
  assert.ok(isHit(none, [0, 0, 0, 2], 3));
  assert.ok(!isHit(none, [0, 0, 0, -1], 3));
});

test("danh hiệu theo số dấu đúng", () => {
  assert.deepEqual([20, 19, 18, 14, 13, 8, 7, 0].map((n) => rankOf(n).won), [true, true, true, true, false, false, false, false]);
  assert.equal(rankOf(19).title, "Cái bóng của Composite Man");
  assert.equal(rankOf(8).title, "Tập sự theo dấu");
  assert.equal(rankOf(0).title, "Người qua đường");
});
