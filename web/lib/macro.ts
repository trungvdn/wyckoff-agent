// Định dạng số vĩ mô (#83): giá trị theo đơn vị, kỳ theo tần suất, thay đổi theo loại và câu mô tả diễn biến.
// Mọi con số do API tính (wyckoff/macro_view.py); ở đây chỉ chọn cách viết.
import { fmtDate, fmtDec1, fmtDec2, fmtInt, fmtPct2 } from "@/lib/format";
import type { MacroChangeKind, MacroDataReason, MacroFreq } from "@/lib/types";

/** Giá trị kèm đơn vị. Số "triệu USD" hiển thị thành tỷ USD cho gọn. */
export function macroValue(v: number | null | undefined, unit: string): string {
  if (v == null) return "—";
  if (unit === "triệu USD") return `${fmtDec2(v / 1000)} tỷ USD`;
  if (unit === "tỷ USD") return `${fmtDec1(v)} tỷ USD`;   // quy mô GDP: 514,7
  if (unit === "%") return `${fmtDec2(v)}%`;
  if (unit === "VND") return `${fmtInt(v)} đ`;
  if (unit === "chỉ số") return fmtDec2(v);
  if (unit === "điểm") return `${fmtDec1(v)} điểm`;   // PMI: S&P Global công bố một chữ số thập phân (52,1)
  return `${fmtDec2(v)} ${unit}`;
}

/** Kỳ: ngày (dd/mm/yyyy), tháng (mm/yyyy), quý (Q3/2026), năm (2026). */
export function macroPeriod(period: string, freq: MacroFreq | "M"): string {
  if (period.length === 4) return period;
  const [y, m] = [period.slice(0, 4), Number(period.slice(5, 7))];
  if (freq === "D") return fmtDate(period);
  if (freq === "Q") return `Q${Math.ceil(m / 3)}/${y}`;
  return `${String(m).padStart(2, "0")}/${y}`;
}

/** Thay đổi: điểm % (pt), % thay đổi (pct) hoặc chênh lệch theo đơn vị (abs). */
export function macroChange(c: number | null | undefined, kind: MacroChangeKind, unit: string): string {
  if (c == null) return "—";
  if (kind === "pct") return fmtPct2(c);
  const sign = c > 0 ? "+" : "";
  if (kind === "pt") return `${sign}${fmtDec2(c)} điểm %`;
  return `${sign}${macroValue(c, unit)}`;
}

/** Giá trị tách số và đơn vị để đơn vị in nhỏ hơn: `{ num: "5,09", unit: "%" }`, `{ num: "25.659", unit: "đ" }`. */
export function macroParts(v: number | null | undefined, unit: string): { num: string; unit: string } {
  if (v == null) return { num: "—", unit: "" };
  if (unit === "triệu USD") return { num: fmtDec2(v / 1000), unit: "tỷ USD" };
  if (unit === "tỷ USD") return { num: fmtDec1(v), unit: "tỷ USD" };
  if (unit === "%") return { num: fmtDec2(v), unit: "%" };
  if (unit === "VND") return { num: fmtInt(v), unit: "đ" };
  if (unit === "chỉ số") return { num: fmtDec2(v), unit: "" };
  if (unit === "điểm") return { num: fmtDec1(v), unit };   // PMI: một chữ số thập phân như macroValue
  return { num: fmtDec2(v), unit };
}

/** Thay đổi đổi sang bps (điểm cơ bản) cho lãi suất: -0,5 điểm % -> "-50 bps". */
export const macroBps = (c: number | null | undefined) => (c == null ? "—" : `${c > 0 ? "+" : ""}${fmtInt(Math.round(c * 100))} bps`);

/** Kỳ ngắn cho chú thích so sánh: "T10/2026", "Q3/2026", "20/11/2026". */
export function macroPeriodShort(period: string, freq: MacroFreq): string {
  if (freq === "D") return fmtDate(period);
  if (freq === "Q") return `Q${Math.ceil(Number(period.slice(5, 7)) / 3)}/${period.slice(0, 4)}`;
  return `T${Number(period.slice(5, 7))}/${period.slice(0, 4)}`;
}

/** Nhóm của chỉ số trên trang Vĩ mô Việt Nam (trùng 4 trụ cột Bức tranh vĩ mô): màu icon, viền mảnh đầu thẻ. */
export type MacroPillarKey = "growth" | "inflation" | "monetary" | "fx";
const PILLAR_OF: Record<string, MacroPillarKey> = {
  vn_gdp_yoy: "growth", vn_pmi: "growth", vn_cpi_yoy: "inflation",
  vn_refi_rate: "monetary", vn_rediscount_rate: "monetary", vn_interbank_on: "monetary", vn_interbank_1w: "monetary",
  vn_interbank_1m: "monetary", vn_deposit_12m: "monetary",
  vn_central_rate: "fx", vn_usd_avg: "fx", vn_exports: "fx", vn_imports: "fx", vn_trade_balance: "fx",
};
export const macroPillarOf = (key: string): MacroPillarKey => PILLAR_OF[key] ?? "fx";

/** Lý do trạng thái dữ liệu (wyckoff/macro_view.py `REASONS`): nhãn ngắn cho người dùng, không có lỗi thô. */
export const REASON_LABEL: Record<MacroDataReason, string> = {
  on_time: "Đúng lịch",
  effective: "Đang hiệu lực",
  no_data: "Chưa có số liệu",
  sync_failed: "Đồng bộ thất bại",
  source_blocked: "Nguồn chặn truy cập",
  sync_partial: "Đồng bộ một phần",
  source_pending: "Nguồn chưa công bố kỳ mới",
  awaiting_source: "Đang chờ nguồn công bố",
  manual_pending: "Chờ nhập tay kỳ mới",
};
/** Giải thích thêm cho từng lý do, hiện trong bảng Tình trạng dữ liệu. */
export const REASON_HINT: Record<MacroDataReason, string> = {
  on_time: "Đã có kỳ mới nhất theo lịch công bố thường lệ.",
  effective: "Mức điều hành giữ tới khi có quyết định mới, không có lịch định kỳ.",
  no_data: "Database chưa có kỳ nào của chỉ số này.",
  sync_failed: "Lần đồng bộ gần nhất không lấy được số từ nguồn; số đang hiện là kỳ cũ.",
  source_blocked: "Trang nguồn từ chối máy đồng bộ (tường lửa, chống bot); hệ thống không vượt chặn. Số đang hiện là kỳ cũ, cần đồng bộ từ máy được nguồn cho phép.",
  sync_partial: "Lần đồng bộ gần nhất chỉ lấy được một phần bảng biểu của nguồn.",
  source_pending: "Đồng bộ chạy bình thường, nguồn chưa đăng kỳ mới hoặc đăng muộn hơn thường lệ.",
  awaiting_source: "Kỳ sau đã kết thúc nhưng nguồn có độ trễ công bố dài (hoặc vừa qua ngày thường lệ), chưa quá hạn: chưa tính là đúng lịch.",
  manual_pending: "Chỉ số nhập tay từ bản tin (không có job tự lấy), chờ quản trị viên nhập kỳ mới.",
};
