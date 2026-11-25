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

export function fmtVolume(v: Num): string {
  if (v == null) return "—";
  if (v >= 1e6) return `${P1.format(v / 1e6)} tr`;
  if (v >= 1e3) return `${P1.format(v / 1e3)} N`;
  return P0.format(v);
}

/** Số tiền (đồng) theo triệu: 159260000 -> "159,26 tr"; `signed` thêm dấu + cho số dương. */
export function fmtMillion(vnd: Num, signed = false): string {
  if (vnd == null) return "—";
  return `${signed && vnd > 0 ? "+" : ""}${P2.format(vnd / 1e6)} tr`;
}

/** Số tiền (đồng) theo tỷ: 6520080000 -> "6,52 tỷ" (giá trị khớp ở khung Bước giá, #89). */
export const fmtBillion = (vnd: Num) => (vnd == null ? "—" : `${P2.format(vnd / 1e9)} tỷ`);

/** Số tiền tròn triệu cho chữ lớn: 100000000 -> "100 triệu" (trang Bắt đầu, #88). */
export const fmtMillionWords = (vnd: Num) => (vnd == null ? "—" : `${P0.format(Math.round(vnd / 1e6))} triệu`);

/** Chi phí LLM (USD, #41): dưới 1 USD lấy 4 chữ số thập phân để không thành 0,00. 0.0123 -> "0,0123 USD". */
export const fmtUsd = (x: Num) => (x == null ? "—" : `${(Math.abs(x) < 1 ? P4 : P2).format(x)} USD`);

/** Số tiền đồng: 199000 -> "199.000 đ" (gói đăng ký). */
export const fmtVnd = (vnd: Num) => (vnd == null ? "—" : `${P0.format(vnd)} đ`);

/** "2026-11-20T11:01:36+07:00" -> "11:01:36" (giờ Việt Nam từ API). */
export function fmtTime(iso: string | null | undefined): string {
  if (!iso || iso.length < 19) return "—";
  return iso.slice(11, 19);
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
