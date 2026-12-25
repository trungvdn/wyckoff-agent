// CSV cho Excel tiếng Việt (lib/csv.ts): BOM, dấu ;, ô có dấu nháy, chặn công thức ở ô chữ.
import assert from "node:assert/strict";
import { test } from "node:test";
import { toCsv } from "./csv.ts";

const num = (x) => String(x).replace(".", ",");

test("số âm giữ nguyên, ô trống để trống", () => {
  assert.equal(toCsv([["Mã", "Phiên (%)"], ["HPG", -2.5], ["FPT", null]], num), "\uFEFFMã;Phiên (%)\r\nHPG;-2,5\r\nFPT;\r\n");
});

test("ô chữ có dấu phân cách, dấu nháy thì bọc lại", () => {
  assert.equal(toCsv([['A;B "C"', "x\ny"]], num), '\uFEFF"A;B ""C""";"x\ny"\r\n');
});

test("ô chữ bắt đầu như công thức thì thêm dấu nháy đơn", () => {
  assert.equal(toCsv([["=1+1", "+84", "-x", "@a", "a=b"]], num), "\uFEFF'=1+1;'+84;'-x;'@a;a=b\r\n");
});
