// File CSV mở được ngay bằng Excel tiếng Việt, cùng quy ước với wyckoff/export_csv.py (#66): UTF-8 có BOM, phân cách `;`, xuống dòng CRLF.
// Module thuần (không import runtime) để test bằng `node --test`: hàm định dạng số truyền vào qua `num`.

export type Cell = string | number | null;

/** Ô chữ bắt đầu bằng ký tự này thì Excel có thể chạy như công thức: thêm dấu nháy đơn. */
const FORMULA = /^[=+\-@\t\r]/;

function cell(x: Cell, num: (n: number) => string): string {
  if (x == null) return "";
  const s = typeof x === "number" ? num(x) : FORMULA.test(x) ? `'${x}` : x;
  return /[;"\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}

export const toCsv = (rows: Cell[][], num: (n: number) => string) => `\uFEFF${rows.map((r) => r.map((x) => cell(x, num)).join(";")).join("\r\n")}\r\n`;

/** Tải một file chữ về máy, không gửi gì lên server. */
export function downloadText(name: string, text: string, type = "text/csv;charset=utf-8") {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}
