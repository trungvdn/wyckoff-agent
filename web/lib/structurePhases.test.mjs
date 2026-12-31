import assert from "node:assert/strict";
import { test } from "node:test";
import { boxRange, structurePhases } from "./structurePhases.ts";

const phase_segments = [
  { phase: "B", i0: 0, i1: 9 }, { phase: "E", i0: 10, i1: 19 }, { phase: "A", i0: 20, i1: 39 }, { phase: "B", i0: 40, i1: 60 },
];

test("chỉ giữ pha của cấu trúc đang vẽ khung, kể cả pha A mở trước khung", () => {
  const ranges = [{ drawn: false, i0: 0, i1: 9 }, { drawn: true, i0: 25, i1: 60 }];
  assert.deepEqual(structurePhases({ phase_segments, ranges }).map((g) => g.i0), [20, 40]);
});

test("không có khung hiện tại thì giữ mọi đoạn", () => {
  assert.equal(structurePhases({ phase_segments, ranges: [{ drawn: false, i0: 0, i1: 9 }] }).length, 4);
});

test("khung theo `drawn`; API cũ chưa có trường này thì theo `current`", () => {
  assert.equal(boxRange([{ id: 1, current: false }, { id: 2, current: true }]).id, 2);
  assert.equal(boxRange([{ id: 1, current: false, drawn: true }, { id: 2, current: false, drawn: false }]).id, 1);
  assert.equal(boxRange([{ id: 1, current: false }]), null);
});
