// Test luật và độ cân bằng của trò Tín Hiệu Vĩ Mô (#103). Chạy: `npm run test:unit`.
import assert from "node:assert/strict";
import { test } from "node:test";
import { BOATS, FLEET, LIVES, NOISES, SIGNALS, STAGES, WHOLE_BONUS, bestFlags, makeVoyage, maxGain, moveOf, reasonOf, scoreFlags } from "./games/macroSignalCases.ts";

const boat = (id) => BOATS.find((b) => b.id === id);
const voyages = Array.from({ length: 1500 }, () => makeVoyage());

test("thu thứ đắt lên thì nổi, trả thứ đắt lên thì chìm, hai chiều bù nhau", () => {
  assert.equal(moveOf(boat("oil"), [0, 0, 1, 0]), 2);
  assert.equal(moveOf(boat("aviation"), [0, 0, 1, 0]), -2);
  assert.equal(moveOf(boat("aviation"), [0, 1, -1, 0]), 1);
  assert.equal(moveOf(boat("steel"), [1, 0, 0, 1]), 0);
  assert.equal(moveOf(boat("oil"), null), 0);
});

test("lý do nói đúng chiều và nhắc phần bù lại", () => {
  assert.equal(reasonOf(boat("oil"), [0, 0, -1, 0]), "thu dầu, dầu rẻ đi.");
  assert.equal(reasonOf(boat("aviation"), [0, 1, -1, 0]), "trả dầu, dầu rẻ đi. Bớt một phần vì trả đô la, đô la đắt lên.");
  assert.match(reasonOf(boat("steel"), [1, 0, 0, 1]), /bù nhau/);
  assert.match(reasonOf(boat("realestate"), [0, 0, 1, 0]), /không chở/);
});

test("chấm cờ: đúng được độ mạnh, sai hướng hoặc đứng yên mất mạng", () => {
  const stage = { news: [], boats: [boat("oil"), boat("aviation"), boat("realestate")], push: [0, 0, 1, 0] };
  assert.deepEqual(scoreFlags(stage, { 0: 1, 1: -1 }), { gain: 4, lost: 0 });
  assert.deepEqual(scoreFlags(stage, { 0: -1, 2: 1 }), { gain: 0, lost: 2 });
  assert.deepEqual(scoreFlags(stage, {}), { gain: 0, lost: 0 });
});

test("mọi ván đúng khuôn, không lặp tin, tối đa không vượt trần 45", () => {
  for (const v of voyages) {
    const titles = v.flatMap((s) => s.news.map((n) => n.title));
    assert.equal(new Set(titles).size, titles.length);
    v.forEach((s, i) => {
      assert.equal(s.news.length, STAGES[i].length);
      assert.equal(s.news.filter((n) => !n.push).length, STAGES[i].filter((x) => x === "noise").length);
      assert.equal(new Set(s.boats.map((b) => b.id)).size, FLEET);
      assert.equal(bestFlags(s).length, 3);
      const moves = s.boats.map((b) => moveOf(b, s.push));
      assert.ok(moves.some((m) => m > 0) && moves.some((m) => m < 0));
    });
    assert.ok(v.reduce((n, s) => n + maxGain(s), WHOLE_BONUS) <= 45);
  }
});

/** Hạt Mầm trung bình của một cách chơi */
function average(choose) {
  let sum = 0;
  for (const v of voyages) {
    let lives = LIVES, got = 0;
    for (const s of v) {
      const r = scoreFlags(s, choose(s));
      got += r.gain;
      lives -= r.lost;
      if (lives <= 0) break;
    }
    sum += got + (lives === LIVES ? WHOLE_BONUS : 0);
  }
  return sum / voyages.length;
}
const toFlags = (xs) => Object.fromEntries(xs.map((x) => [x.i, Math.sign(x.move)]));

test("đọc đúng hơn hẳn cắm một cờ, bấm bừa thì đắm", () => {
  const all = average((s) => toFlags(bestFlags(s)));
  const one = average((s) => toFlags(bestFlags(s).slice(0, 1)));
  const wild = average(() => Object.fromEntries([0, 1, 2].map((i) => [i, Math.random() < 0.5 ? 1 : -1])));
  assert.ok(all > 33 && all < 39, `đọc đúng ${all}`);
  assert.ok(one > 18 && one < 24, `một cờ ${one}`);
  assert.ok(wild < 5, `bấm bừa ${wild}`);
});

test("ưu tiên tin chưa gặp", () => {
  const seen = SIGNALS.slice(0, 4).map((n) => n.title);
  const met = (v) => v.flatMap((s) => s.news).filter((n) => seen.includes(n.title)).length;
  const avg = (f) => Array.from({ length: 300 }, f).reduce((n, v) => n + met(v), 0) / 300;
  assert.ok(avg(() => makeVoyage(seen)) < avg(() => makeVoyage()) / 2);
});

test("chữ trong tin không khuyến nghị mua bán", () => {
  for (const n of [...SIGNALS, ...NOISES]) assert.doesNotMatch(`${n.title} ${n.note}`, /nên mua|nên bán|khuyến nghị|cổ phiếu/i);
});
