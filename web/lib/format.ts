// Định dạng số / ngày kiểu Việt Nam (22,75; 1.699,62; 03/11/2026). Giá tính bằng nghìn đồng.
const nf = (d: number) => new Intl.NumberFormat("vi-VN", { minimumFractionDigits: d, maximumFractionDigits: d });
const P2 = nf(2);
const P1 = nf(1);
const P0 = nf(0);
const P4 = nf(4);

type Num = number | null | undefined;

export const fmtPrice = (x: Num) => (x == null ? "—" : P2.format(x));
export const fmtRatio = (x: Num) => (x == null ? "—" : P2.format(x));
export const fmtPct = (x: Num) => (x == null ? "—" : `${x > 0 ? "+" : ""}${P1.format(x)}%`);
export const fmtPct2 = (x: Num) => (x == null ? "—" : `${x > 0 ? "+" : ""}${P2.format(x)}%`);
export const fmtInt = (x: Num) => (x == null ? "—" : P0.format(x));
export const fmtDec1 = (x: Num) => (x == null ? "—" : P1.format(x)); // một chữ số thập phân: 1,7
export const fmtDec2 = (x: Num) => (x == null ? "—" : P2.format(x)); // hai chữ số thập phân, không dấu +: 5,09
/** Hai chữ số thập phân có dấu: 8 -> "+8,00", -3.5 -> "-3,50" (mức thay đổi điểm chỉ số trên thẻ Bảng giá). */
export const fmtSignedDec2 = (x: Num) => (x == null ? "—" : `${x > 0 ? "+" : ""}${P2.format(x)}`);
const G2 = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 });
/** Tỷ lệ cấu hình không thừa số 0: 12 -> "12%", 0.15 -> "0,15%" (lãi vay, tỷ lệ Margin). */
export const fmtRate = (x: Num) => (x == null ? "—" : `${G2.format(x)}%`);
/** Bội số định giá không thừa số 0: 6.5 -> "6,5x", 15 -> "15x" (P/E, P/B ở Cân Định Giá). */
export const fmtMultiple = (x: Num) => (x == null ? "—" : `${G2.format(x)}x`);
/** Tốc độ tăng trưởng có dấu, không thừa số 0: 35 -> "+35%", -18 -> "-18%", 0 -> "0%" (tăng trưởng EPS). */
export const fmtGrowth = (x: Num) => (x == null ? "—" : `${x > 0 ? "+" : ""}${G2.format(x)}%`);
/** Tỷ trọng, không dấu +: 42.5 -> "42,50%" (cơ cấu tài sản, tab Tài sản của Đầu tư giả lập). */
export const fmtWeight = (x: Num) => (x == null ? "—" : `${P2.format(x)}%`);

/** Thời lượng ước tính từ số phút: dưới 60 phút ghi phút, từ 60 phút làm tròn tới nửa giờ.
 *  45 -> "~45 phút", 90 -> "~1,5 giờ", 125 -> "~2 giờ", 0 -> "—". */
export function fmtDuration(minutes: Num): string {
  if (minutes == null || minutes <= 0) return "—";
  if (minutes < 60) return `~${P0.format(minutes)} phút`;
  return `~${G2.format(Math.round(minutes / 30) / 2)} giờ`;
}

export function fmtVolume(v: Num): string {
  if (v == null) return "—";
  if (v >= 1e6) return `${P1.format(v / 1e6)} tr`;
  if (v >= 1e3) return `${P1.format(v / 1e3)} N`;
  return P0.format(v);
}

/** Khối lượng ở khung Bước giá (#89): dưới 1 triệu ghi đủ số để đọc thẳng (297200 -> "297.200"), từ 1 triệu như `fmtVolume` ("1,2 tr"). */
export const fmtBoardVolume = (v: Num) => (v == null ? "—" : v >= 1e6 ? fmtVolume(v) : P0.format(v));

/** Số tiền (đồng) theo triệu: 159260000 -> "159,26 tr"; `signed` thêm dấu + cho số dương. */
export function fmtMillion(vnd: Num, signed = false): string {
  if (vnd == null) return "—";
  return `${signed && vnd > 0 ? "+" : ""}${P2.format(vnd / 1e6)} tr`;
}

/** Số tiền (đồng) theo tỷ: 6520080000 -> "6,52 tỷ" (giá trị khớp ở khung Bước giá, #89). */
export const fmtBillion = (vnd: Num) => (vnd == null ? "—" : `${P2.format(vnd / 1e9)} tỷ`);

/** Số tiền (đồng) theo tỷ, không đơn vị, cho bảng báo cáo tài chính ghi "tỷ đồng" ở tiêu đề: 1725360000000 -> "1.725,4";
 *  âm giữ dấu trừ: -82000000000 -> "-82,0". */
export const fmtTy = (vnd: Num) => (vnd == null ? "—" : P1.format(vnd / 1e9));

/** Số lần: 1.25 -> "1,25 lần" (tỷ số thanh toán, nợ trên vốn chủ). */
export const fmtTimes = (x: Num) => (x == null ? "—" : `${P2.format(x)} lần`);

/** Số tiền tròn triệu cho chữ lớn: 100000000 -> "100 triệu" (trang Bắt đầu, #88). */
export const fmtMillionWords = (vnd: Num) => (vnd == null ? "—" : `${P0.format(Math.round(vnd / 1e6))} triệu`);

/** Chi phí LLM (USD, #41): dưới 1 USD lấy 4 chữ số thập phân để không thành 0,00. 0.0123 -> "0,0123 USD". */
export const fmtUsd = (x: Num) => (x == null ? "—" : `${(Math.abs(x) < 1 ? P4 : P2).format(x)} USD`);

// Đầu tư giả lập theo .claude/rules/money.md (bảng điện): giá dấu chấm thập phân, tiền đủ đồng, lãi lỗ kèm %.
const BOARD = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: false });
const C2 = new Intl.NumberFormat("vi-VN", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
const C1 = new Intl.NumberFormat("vi-VN", { minimumFractionDigits: 0, maximumFractionDigits: 1 });

/** Giá kiểu bảng điện, nghìn đồng: 25.45 -> "25.45"; 120 -> "120.00". */
export const fmtBoardPrice = (x: Num) => (x == null ? "—" : BOARD.format(x));

/** Giá cho ô nhập lệnh: 28.9 -> "28.90" (parsePrice đọc cả dấu chấm và dấu phẩy). */
export const boardPriceInput = (k: number) => BOARD.format(k);

/** Khoảng trắng không ngắt (U+00A0): số và đơn vị không tách dòng. */
const NBSP = String.fromCharCode(160);

/** Tiền đủ đồng: 150250000 -> "150.250.000 đ" (khoảng trắng không ngắt trước "đ"); `signed` thêm "+" cho số dương. */
export function fmtMoney(vnd: Num, signed = false): string {
  if (vnd == null) return "—";
  return `${signed && vnd > 0 ? "+" : ""}${P0.format(Math.round(vnd))}${NBSP}đ`;
}

/** Lãi lỗ: (2450000, 12.45) -> "+2.450.000 đ (+12,45%)"; không có % thì chỉ số tiền; 0 -> "0 đ (0,00%)". */
export function fmtPnl(vnd: Num, pct?: Num): string {
  if (vnd == null) return "—";
  const money = fmtMoney(vnd, true);
  return pct == null ? money : `${money}${NBSP}(${pct > 0 ? "+" : ""}${P2.format(pct)}%)`;
}

/** Tiền rút gọn theo ngưỡng: 540000000 -> "540 Tr"; 18450500000000 -> "18.450,5 Tỷ"; dưới 1 triệu -> "850.000 đ".
 *  `lower`: đơn vị viết thường cạnh số khối lượng `fmtVolume` ("tr"): 52376940000000 -> "52.376,94 tỷ" (tab Thông tin). */
export function fmtCompactVnd(vnd: Num, lower = false): string {
  if (vnd == null) return "—";
  const a = Math.abs(vnd);
  if (a >= 1e9) return `${C2.format(vnd / 1e9)}${NBSP}${lower ? "tỷ" : "Tỷ"}`;
  if (a >= 1e6) return `${C2.format(vnd / 1e6)}${NBSP}${lower ? "tr" : "Tr"}`;
  return fmtMoney(vnd);
}

/** Số cổ phiếu rút gọn cho cột hẹp (Room ở Bảng giá): 1209500000 -> "1.209,5 tr" (từ 1 triệu, 1 chữ số thập phân,
 *  bỏ số 0 thừa: 5000000 -> "5 tr"); dưới 1 triệu đủ số: 850000 -> "850.000". */
export function fmtCompactShares(x: Num): string {
  if (x == null) return "—";
  return Math.abs(x) >= 1e6 ? `${C1.format(x / 1e6)}${NBSP}tr` : P0.format(x);
}

/** Số tiền đồng: 199000 -> "199.000 đ" (gói đăng ký). */
export const fmtVnd = (vnd: Num) => (vnd == null ? "—" : `${P0.format(vnd)} đ`);

/** "2026-11-20T11:01:36+07:00" -> "11:01:36" (giờ Việt Nam từ API). */
export function fmtTime(iso: string | null | undefined): string {
  if (!iso || iso.length < 19) return "—";
  return iso.slice(11, 19);
}

const VN_DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" });

/** Giờ của tin trong danh sách (chuông thông báo): hôm nay theo giờ Việt Nam ghi giờ "14:45", ngày khác ghi ngày
 *  "03/12/2026". "2026-12-04T14:45:10+07:00" ngày 04/12 -> "14:45"; ngày 05/12 -> "04/12/2026". */
export function fmtClockOrDate(iso: string | null | undefined, now: Date = new Date()): string {
  if (!iso) return "—";
  return iso.slice(0, 10) === VN_DAY.format(now) ? iso.slice(11, 16) : fmtDate(iso);
}

/** Nhóm ngày của danh sách thông báo: "Hôm nay", "Hôm qua", ngày khác "Thứ Năm, 03/12/2026" (ngày theo giờ Việt
 *  Nam trong chuỗi ISO của API). */
export function fmtDayLabel(iso: string | null | undefined, now: Date = new Date()): string {
  if (!iso) return "—";
  const day = iso.slice(0, 10);
  if (day === VN_DAY.format(now)) return "Hôm nay";
  if (day === VN_DAY.format(new Date(now.getTime() - 86_400_000))) return "Hôm qua";
  return fmtWeekdayDate(iso);
}

/** "2026-12-04T14:45:10+07:00" -> "14:45" (giờ đã là giờ Việt Nam từ API). */
export function fmtHourMinute(iso: string | null | undefined): string {
  return iso && iso.length >= 16 ? iso.slice(11, 16) : "—";
}

/** "2026-11-12T14:05:00+07:00" -> "12/11/2026 14:05" (giờ đã là giờ Việt Nam từ API). */
export function fmtDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  return `${fmtDate(iso)} ${iso.slice(11, 16)}`;
}

const WEEKDAYS = ["Chủ nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];

/** "2026-12-05T20:00:00+07:00" -> "20:00 Thứ Bảy, 05/12/2026" (giờ lễ trao giải, giờ Việt Nam từ API). */
export function fmtWhen(iso: string | null | undefined): string {
  if (!iso) return "—";
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return `${iso.slice(11, 16)} ${WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]}, ${fmtDate(iso)}`;
}

/** "2026-11-27" -> "Thứ Sáu, 27/11/2026" (dòng ngày giờ ở hàng chào trang Hôm nay). */
export function fmtWeekdayDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return `${WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]}, ${fmtDate(iso)}`;
}

/** Đếm ngược: 183_000_000 ms -> "2 ngày 02:50:00"; dưới một ngày -> "02:50:00"; âm -> "00:00:00". */
export function fmtCountdown(ms: Num): string {
  if (ms == null) return "—";
  const s = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(s / 86400);
  const hms = [Math.floor((s % 86400) / 3600), Math.floor((s % 3600) / 60), s % 60].map((x) => String(x).padStart(2, "0")).join(":");
  return days > 0 ? `${days} ngày ${hms}` : hms;
}

/** "2026-10-02" -> "02/10/2026" */
export function fmtDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const [y, m, d] = iso.slice(0, 10).split("-");
  return `${d}/${m}/${y}`;
}

/** Nhãn trục: khung ngày "02/10", khung tuần "02/10/26", "full" -> dd/mm/yyyy */
export function fmtDateShort(iso: string | null | undefined, mode: "1D" | "1W" | "full" = "1D"): string {
  if (!iso) return "";
  const [y, m, d] = iso.slice(0, 10).split("-");
  if (mode === "full") return `${d}/${m}/${y}`;
  return mode === "1W" ? `${d}/${m}/${y.slice(2)}` : `${d}/${m}`;
}

/** Nội dung pill trạng thái khi đã có dữ liệu. */
/** Độ dài bằng chữ: `6 phút 40 giây`, `10 phút` */
export function fmtMinSec(seconds: Num): string {
  if (seconds == null) return "—";
  const s = Math.max(0, Math.round(seconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  if (!m) return `${r} giây`;
  return r ? `${m} phút ${r} giây` : `${m} phút`;
}

/** Thời điểm trong video, `1:05` (phút:giây). */
export function fmtClock(seconds: Num): string {
  if (seconds == null) return "—";
  const s = Math.floor(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export const readyText =(symbol: string, asOf: string) => `${symbol} · dữ liệu đến ${fmtDate(asOf)}`;
