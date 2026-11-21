// Định dạng số vĩ mô (#83): giá trị theo đơn vị, kỳ theo tần suất, thay đổi theo loại và câu mô tả diễn biến.
// Mọi con số do API tính (wyckoff/macro_view.py); ở đây chỉ chọn cách viết.
import { fmtDate, fmtDec1, fmtDec2, fmtInt, fmtPct2 } from "@/lib/format";
import type { MacroChangeKind, MacroFreq, MacroIndicator } from "@/lib/types";

/** Giá trị kèm đơn vị. Số "triệu USD" hiển thị thành tỷ USD cho gọn. */
export function macroValue(v: number | null | undefined, unit: string): string {
  if (v == null) return "—";
  if (unit === "triệu USD") return `${fmtDec2(v / 1000)} tỷ USD`;
  if (unit === "tỷ USD") return `${fmtDec1(v)} tỷ USD`;   // quy mô GDP: 514,7
  if (unit === "%") return `${fmtDec2(v)}%`;
  if (unit === "VND") return `${fmtInt(v)} đ`;
  if (unit === "chỉ số") return fmtDec2(v);
  return `${fmtDec2(v)} ${unit}`;
}

/** Giá trị cho trục và nhãn biểu đồ: không kèm đơn vị, "triệu USD" theo tỷ USD. */
export function macroAxis(v: number, unit: string): string {
  if (unit === "triệu USD") return fmtDec2(v / 1000);
  if (unit === "VND" || unit === "tỷ USD") return fmtInt(v);
  return fmtDec2(v);
}

/** Đơn vị hiển thị trên biểu đồ. */
export const macroAxisUnit = (unit: string) => (unit === "triệu USD" ? "tỷ USD" : unit === "VND" ? "đồng" : unit);

/** Kỳ: ngày (dd/mm/yyyy), tháng (mm/yyyy), quý (Q3/2026), năm (2026). */
export function macroPeriod(period: string, freq: MacroFreq | "M"): string {
  if (period.length === 4) return period;
  const [y, m] = [period.slice(0, 4), Number(period.slice(5, 7))];
  if (freq === "D") return fmtDate(period);
  if (freq === "Q") return `Q${Math.ceil(m / 3)}/${y}`;
  return `${String(m).padStart(2, "0")}/${y}`;
}

const ROMAN = ["I", "II", "III", "IV"];

/** Kỳ ghi đủ chữ cho đầu thẻ: "Ngày 19/11/2026", "Tháng 10/2026", "Quý III/2026". */
export function macroPeriodLong(period: string, freq: MacroFreq): string {
  const m = Number(period.slice(5, 7));
  if (freq === "D") return `Ngày ${fmtDate(period)}`;
  if (freq === "Q") return `Quý ${ROMAN[Math.ceil(m / 3) - 1]}/${period.slice(0, 4)}`;
  return `Tháng ${macroPeriod(period, "M")}`;
}

/** Thay đổi: điểm % (pt), % thay đổi (pct) hoặc chênh lệch theo đơn vị (abs). */
export function macroChange(c: number | null | undefined, kind: MacroChangeKind, unit: string): string {
  if (c == null) return "—";
  if (kind === "pct") return fmtPct2(c);
  const sign = c > 0 ? "+" : "";
  if (kind === "pt") return `${sign}${fmtDec2(c)} điểm %`;
  return `${sign}${macroValue(c, unit)}`;
}

/** Tên kỳ của chuỗi đã gộp (số ngày gộp theo tháng). */
export const periodWord = (freq: MacroFreq) => (freq === "Q" ? "quý" : "tháng");

/** Câu mô tả diễn biến, trung tính: chỉ nói tăng, giảm, đi ngang và cao nhất / thấp nhất. */
export function macroNote(c: MacroIndicator): string | null {
  const word = periodWord(c.freq);
  const parts: string[] = [];
  if (c.extreme) parts.push(`${c.extreme.kind === "max" ? "Cao nhất" : "Thấp nhất"} ${c.extreme.n} ${word}`);
  if (c.streak && c.streak.n >= 2) {
    const dir = { up: "Tăng", down: "Giảm", flat: c.step ? "Giữ nguyên" : "Đi ngang" }[c.streak.dir];
    parts.push(`${parts.length ? dir.toLowerCase() : dir} ${c.streak.n} ${word}${c.step ? "" : " liên tiếp"}`);
  }
  return parts.length ? parts.join(", ") : null;
}
