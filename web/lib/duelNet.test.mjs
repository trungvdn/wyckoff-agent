// Luật lưới đỡ của Đấu Trường Nến Mù (#103) khớp từng đồng với server (`tests/test_duel_net.py` giữ bộ số đúng).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { beltsOf, feats, netLevels, netOutcome, netRoi, netSeeds, newNetBook, roundStart, runNet } from "./games/duelNet.ts";

const { rules, cases } = JSON.parse(readFileSync(new URL("./fixtures/duel-net.json", import.meta.url), "utf8"));

test("tiền, lưới, lần ngã, đai khớp với server", () => {
  let n = 0;
  for (const s of cases) for (const run of s.runs) {
    const k = runNet(s.bars, rules, run.picks, 79, true);
    assert.equal(k.cash, run.nav, `${s.id} ${run.picks}`);
    assert.deepEqual(k.log.map((x) => x.net), run.nets);
    assert.deepEqual(k.log.map((x) => x.fall && x.fall.i), run.falls);
    assert.deepEqual(beltsOf(k), run.belts);
    n += run.falls.filter(Boolean).length;
  }
  assert.ok(n > 50, "bộ số phải có đủ lần ngã");
});

test("chạy dở giữa hiệp chỉ đọc các nến đã hiện", () => {
  const { bars, runs } = cases[0];
  const cut = 40;
  const hidden = bars.map((b, i) => (i <= cut ? b : { o: 1, h: 1, l: 1, c: 1, v: 1 }));
  for (const { picks } of runs) assert.deepEqual(runNet(hidden, rules, picks, cut), runNet(bars, rules, picks, cut));
  assert.equal(roundStart(rules, 0), 19);
  assert.equal(netRoi(newNetBook(rules), bars, 19, rules), 0);
});

test("chỉ cho kéo lưới khi lưới mới cao hơn", () => {
  const f = feats(cases[0].bars, 19);
  const k = { ...newNetBook(rules), qty: 100, entry: f.close };
  assert.equal(netLevels({ ...k, net: f.close - 1 }, f, rules).pull, null);
  assert.ok(netLevels({ ...k, net: 1 }, f, rules).pull > 1);
});

test("không vào sân thì không thắng, thưởng tối đa 20", () => {
  assert.equal(netOutcome(0, -5, false), "lose");
  assert.equal(netOutcome(-2, 0, true, false), "win");
  assert.equal(netOutcome(0.05, 0, true), "draw");
  assert.equal(netSeeds(rules, "win", ["knife", "reentry", "early"]), 20);
  assert.equal(netSeeds(rules, "lose", []), 0);
});
