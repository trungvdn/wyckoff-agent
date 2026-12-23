// Test luật và bộ hồ sơ của trò Thám Tử Báo Cáo Tài Chính (#103). Chạy: `npm run test:unit`.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  CASES, KINDS, ROUNDS, ROW_KEYS, change, changePct, flagsOf, goodRun, isProof, pickRun, pointsFor, total,
} from "./games/redflagCases.ts";

test("mọi hồ sơ cùng 10 dòng, sổ sách khớp, chỉ một kết luận", () => {
  assert.equal(CASES.length, 20);
  assert.equal(new Set(CASES.map((c) => c.id)).size, CASES.length);
  assert.equal(new Set(CASES.map((c) => c.name)).size, CASES.length);
  for (const c of CASES) {
    assert.deepEqual(Object.keys(c.data).sort(), [...ROW_KEYS].sort(), c.id);
    for (const q of Object.values(c.data)) assert.ok(q.length === 4 && q.every(Number.isInteger), c.id);
    assert.ok(c.cash.every((v) => v > 0), `${c.id}: tiền cuối quý âm ${c.cash}`);
    assert.ok(flagsOf(c.data).length <= 1, `${c.id}: nhiều án ${flagsOf(c.data)}`);
    assert.ok(isProof(c, c.proofs[0]) && isProof(c, [...c.proofs[0]].reverse()), c.id);
  }
  for (const k of KINDS) assert.equal(CASES.filter((c) => c.kind === k).length, 4, k);
});

test("hồ sơ sạch cách xa ranh giới kết tội, không mập mờ", () => {
  for (const c of CASES.filter((x) => x.kind === "clean")) {
    const { ar, inv, rev, fa, sd, cfo, ni, oi } = c.data;
    for (const q of [ar, inv]) assert.ok(changePct(q) <= 1.2 * Math.max(5, changePct(rev)), c.id);
    assert.ok(total(cfo) > 0.8 * total(ni), `${c.id}: tiền ${total(cfo)} so với lãi ${total(ni)}`);
    assert.ok(change(sd) <= 0 || change(fa) < change(sd) && changePct(fa) < 5, c.id);
    assert.ok(oi[3] < 0.05 * ni[3], c.id);
  }
});

test("mẹo nhìn một dòng không đủ để phá án", () => {
  const rate = (guess) => CASES.filter((c) => guess(c.data) === c.kind).length / CASES.length;
  const by = { ar: "fake-profit", inv: "inventory", sd: "short-funding", fa: "short-funding", oi: "one-off", ld: "clean" };
  const lazy = {
    "lợi nhuận tăng là sạch": (d) => (change(d.ni) > 0 ? "clean" : "inventory"),
    "dòng tiền âm là bán chịu": (d) => (d.cfo[3] < 0 ? "fake-profit" : "clean"),
    "vay ngắn hạn tăng mạnh là lệch kỳ hạn": (d) => (changePct(d.sd) > 50 ? "short-funding" : "clean"),
    "bắt dòng tăng % nhiều nhất": (d) => by[Object.keys(by).sort((a, b) => changePct(d[b]) - changePct(d[a]))[0]],
  };
  for (const [name, g] of Object.entries(lazy)) assert.ok(rate(g) <= 0.5, `${name}: ${rate(g)}`);
});

test("điểm một vụ, trần 75 mỗi lượt", () => {
  assert.equal(pointsFor(true, true, false) * ROUNDS, 75);
  assert.equal(pointsFor(true, false, false), 10);
  assert.equal(pointsFor(true, true, true), 12);
  assert.equal(pointsFor(false, true, true), 0);
});

test("chọn lượt: đa dạng, từ dễ tới khó, ưu tiên hồ sơ chưa gặp", () => {
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let seen = [];
  let old = 0;
  for (let n = 0; n < 400; n += 1) {
    if (n % 4 === 0) seen = [];
    const run = pickRun(seen, random);
    assert.ok(goodRun(run), run.map((c) => c.kind).join());
    assert.equal(new Set(run.map((c) => c.id)).size, ROUNDS);
    assert.ok(run.every((c, i) => i === 0 || run[i - 1].level <= c.level));
    old += run.filter((c) => seen.includes(c.id)).length;
    const ids = run.map((c) => c.id);
    seen = [...seen.filter((x) => !ids.includes(x)), ...ids];
  }
  assert.ok(old / 400 < 0.5, `trung bình ${old / 400} hồ sơ gặp lại trong 4 lượt đầu`);
});

test("lời dẫn không khuyến nghị mua bán", () => {
  for (const c of CASES) assert.doesNotMatch(`${c.trap} ${c.field}`, /nên mua|nên bán|cổ phiếu|khuyến nghị/i, c.id);
});
