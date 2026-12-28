// Định dạng số / ngày kiểu Việt Nam (22,75; 1.699,62; 03/11/2026). Giá tính bằng nghìn đồng.
const nf = (d: number) => new Intl.NumberFormat("vi-VN", { minimumFractionDigits: d, maximumFractionDigits: d });
const P2 = nf(2);
const P1 = nf(1);
const P0 = nf(0);
const P3 = nf(3);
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
const G3 = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 3 });
/** Số trần, tối đa hai chữ số thập phân, bỏ số 0 thừa: 5 -> "5", -2.5 -> "-2,5", 1250 -> "1.250" (khoảng lọc cổ phiếu). */
export const fmtNum2 = (x: Num) => (x == null ? "—" : G2.format(x));
/** Tỷ lệ cấu hình không thừa số 0: 12 -> "12%", 0.15 -> "0,15%" (lãi vay, tỷ lệ Margin). */
export const fmtRate = (x: Num) => (x == null ? "—" : `${G2.format(x)}%`);
/** Lãi suất ở ô nhập, tối đa ba số lẻ, không thừa số 0: 5.5 -> "5,5", 5.525 -> "5,525". */
export const fmtNum3 = (x: Num) => (x == null ? "—" : G3.format(x));
/** Lãi suất ghi đủ ba số lẻ để thẳng cột: 5.525 -> "5,525%", 6.8 -> "6,800%" (bình quân bốn ngân hàng). */
export const fmtRate3 = (x: Num) => (x == null ? "—" : `${P3.format(x)}%`);
/** Bội số định giá không thừa số 0: 6.5 -> "6,5x", 15 -> "15x" (P/E, P/B ở Cân Định Giá). */
export const fmtMultiple = (x: Num) => (x == null ? "—" : `${G2.format(x)}x`);
/** Tốc độ tăng trưởng có dấu, không thừa số 0: 35 -> "+35%", -18 -> "-18%", 0 -> "0%" (tăng trưởng EPS). */
export const fmtGrowth = (x: Num) => (x == null ? "—" : `${x > 0 ? "+" : ""}${G2.format(x)}%`);
/** Mức chênh so với một mốc (khối lượng so với trung bình, phiên trước), `change` = tỷ lệ − 100, server tính từ số gốc:
 *  -12.4 -> "thấp hơn 12,4%", 4.7 -> "cao hơn 4,7%", |x| < 0,05 -> "tương đương", null -> "—". Không viết "thấp hơn 87,6%". */
export const fmtVsDiff = (change: Num) =>
  change == null ? "—" : Math.abs(change) < 0.05 ? "tương đương" : `${change > 0 ? "cao" : "thấp"} hơn ${P1.format(Math.abs(change))}%`;
/** Câu so khối lượng với một mốc, cùng mẫu với `wyckoff/market_session.py::vs_base`:
 *  (87.6, -12.4, "TB20 cùng giờ") -> "đạt 87,6% TB20 cùng giờ, thấp hơn 12,4%". `change` thiếu (số đệm cũ) thì lấy tỷ lệ − 100. */
export const fmtVsBase = (ratio: Num, change: Num, base: string) =>
  ratio == null ? "—" : `đạt ${P1.format(ratio)}% ${base}, ${fmtVsDiff(change ?? Math.round((ratio - 100) * 10) / 10)}`;
/** Tỷ lệ và mức chênh từ hai số gốc (khối lượng cộng dồn ở tooltip biểu đồ): (263, 300) -> { ratio: 87.67, change: -12.33 }. */
export const vsBase = (cur: Num, base: Num) =>
  cur == null || base == null || base <= 0 ? null : { ratio: (cur / base) * 100, change: (cur / base) * 100 - 100 };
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

/** Tỷ đồng làm tròn, không thập phân: 1765000000000 -> "1.765"; -82000000000 -> "-82" (nhãn hình ba chiều, cột theo kỳ). */
export const fmtTy0 = (vnd: Num) => (vnd == null ? "—" : P0.format(Math.round(vnd / 1e9) || 0));

/** Tỷ đồng có dấu, không "-0,0": 1137400000000 -> "+1.137,4"; -3900000000 -> "-3,9"; `whole` bỏ thập phân: "+1.137". */
export function fmtSignedTy(vnd: Num, whole = false): string {
  if (vnd == null) return "—";
  const k = whole ? 1 : 10;
  const v = Math.round((vnd / 1e9) * k) / k || 0;
  return `${v > 0 ? "+" : ""}${(whole ? P0 : P1).format(v)}`;
}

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
 *  `lower`: đơn vị viết thường cạnh số khối lượng `fmtVolume` ("tr"): 52376940000000 -> "52.376,94 tỷ". */
export function fmtCompactVnd(vnd: Num, lower = false): string {
  if (vnd == null) return "—";
  const a = Math.abs(vnd);
  if (a >= 1e9) return `${C2.format(vnd / 1e9)}${NBSP}${lower ? "tỷ" : "Tỷ"}`;
  if (a >= 1e6) return `${C2.format(vnd / 1e6)}${NBSP}${lower ? "tr" : "Tr"}`;
  return fmtMoney(vnd);
}

/** Giá trị mua bán ròng có dấu, một chữ số thập phân để so theo cột: 24818661200 -> "+24,8 Tỷ"; -463800000000 -> "-463,8 Tỷ";
 *  3250000 -> "+3,3 Tr"; 0 -> "0 đ" (Khối ngoại, #11). */
export function fmtNetVnd(vnd: Num): string {
  if (vnd == null) return "—";
  const a = Math.abs(vnd);
  const sign = vnd > 0 ? "+" : "";
  if (a >= 1e9) return `${sign}${P1.format(vnd / 1e9)}${NBSP}Tỷ`;
  if (a >= 1e6) return `${sign}${P1.format(vnd / 1e6)}${NBSP}Tr`;
  return fmtMoney(vnd, true);
}

/** Giá trị theo triệu, luôn một chữ số thập phân để thẳng cột: 36000000 -> "36,0 tr"; 1250400000 -> "1.250,4 tr". */
export function fmtMillion1(vnd: Num): string {
  return vnd == null ? "—" : `${P1.format(vnd / 1e6)}${NBSP}tr`;
}

/** Lãi lỗ rút gọn cùng một đơn vị cho cả dãy hẹp (biểu đồ bậc thang trên điện thoại): 620000 -> "+0,62 Tr"; -1610000 -> "-1,61 Tr"; 0 -> "0 Tr". */
export function fmtSignedMillions(vnd: Num): string {
  if (vnd == null) return "—";
  const s = C2.format(vnd / 1e6).replace(/^-0$/, "0");
  return `${vnd > 0 && s !== "0" ? "+" : ""}${s}${NBSP}Tr`;
}

/** Tỷ trọng trong ô nhập, không ký hiệu %: 12,5 */
export const fmtInputPct = (x: number) => P1.format(x).replace(/,0$/, "");

/** Tỷ lệ 1 chữ số thập phân, không dấu cộng: 9.43 -> "9,4%"; thiếu -> "—". */
export function fmtShare1(x: Num): string {
  return x == null ? "—" : `${fmtDec1(x)}%`;
}

/** % thay đổi 1 chữ số trong ô hẹp, bỏ ký hiệu %: 1.28 -> "+1,3"; -0.52 -> "-0,5"; 0.04 -> "0,0". */
export function fmtChangeCell(x: Num): string {
  if (x == null) return "—";
  if (Math.abs(x) < 0.05) return fmtDec1(0);
  return `${x > 0 ? "+" : ""}${fmtDec1(x)}`;
}

/** Số nguyên có dấu cho nhãn trục: 10 -> "+10", 0 -> "0", -5 -> "-5". */
export function fmtSignedInt(x: Num): string {
  return x == null ? "—" : `${x > 0 ? "+" : ""}${P0.format(x)}`;
}

/** Số cổ phiếu rút gọn cho cột hẹp (Room ở Bảng giá): 1209500000 -> "1.209,5 tr" (từ 1 triệu, 1 chữ số thập phân,
 *  bỏ số 0 thừa: 5000000 -> "5 tr"); dưới 1 triệu đủ số: 850000 -> "850.000". */
export function fmtCompactShares(x: Num): string {
  if (x == null) return "—";
  return Math.abs(x) >= 1e6 ? `${C1.format(x / 1e6)}${NBSP}tr` : P0.format(x);
}

/** Khối lượng ròng có dấu, rút gọn: 2800000 -> "+2,8 tr", -721730 -> "-721.730". */
export function fmtNetShares(x: Num): string {
  return x == null ? "—" : `${x > 0 ? "+" : ""}${fmtCompactShares(x)}`;
}

/** Tỷ lệ phần trăm tròn, không dấu: 152 -> "152%". */
export function fmtPctInt(x: Num): string {
  return x == null ? "—" : `${P0.format(x)}%`;
}

/** % nguyên có dấu cho nhãn trục và đầu đường: 50 -> "+50%", -19.36 -> "-19%", -0.3 -> "0%". */
export function fmtSignedPctInt(x: Num): string {
  return x == null ? "—" : `${fmtSignedInt(Math.round(x) + 0)}%`;
}

/** Giá thay đổi kiểu bảng điện, có dấu: 1.85 -> "+1.85"; 0 -> "0.00". */
export function fmtBoardChange(x: Num): string {
  return x == null ? "—" : `${x > 0 ? "+" : ""}${fmtBoardPrice(x)}`;
}

/** % thay đổi 2 chữ số, làm tròn trước khi đặt dấu để không hiện "-0,00%": -0.001 -> "0,00%", 1.234 -> "+1,23%". */
export function fmtChangePct(x: Num): string {
  if (x == null) return "—";
  const r = Math.round(x * 100) / 100;
  return r === 0 ? `${P2.format(0)}%` : `${r > 0 ? "+" : ""}${P2.format(r)}%`;
}

/** % thay đổi thành chữ, dùng trong câu: -9.24 -> "giảm 9,24%", 1.79 -> "tăng 1,79%", 0 -> "đứng yên", null -> "—". */
export function fmtMoveWords(x: Num): string {
  if (x == null) return "—";
  const r = Math.round(x * 100) / 100;
  return r === 0 ? "đứng yên" : `${r > 0 ? "tăng" : "giảm"} ${P2.format(Math.abs(r))}%`;
}

/** Thay đổi có dấu 2 chữ số, không "-0,00": -0.004 -> "0,00", 8.97 -> "+8,97". */
export function fmtChange(x: Num): string {
  if (x == null) return "—";
  const r = Math.round(x * 100) / 100;
  return r === 0 ? P2.format(0) : `${r > 0 ? "+" : ""}${P2.format(r)}`;
}

/** Tiền đọc thành chữ cho thanh khoản toàn thị trường: 18450500000000 -> "18.450,5 tỷ đồng", 540000000 -> "540 triệu đồng". */
export function fmtVndWords(vnd: Num): string {
  if (vnd == null) return "—";
  const a = Math.abs(vnd);
  if (a >= 1e9) return `${C1.format(vnd / 1e9)}${NBSP}tỷ đồng`;
  if (a >= 1e6) return `${C1.format(vnd / 1e6)}${NBSP}triệu đồng`;
  return `${P0.format(vnd)}${NBSP}đồng`;
}

/** Số cổ phiếu đọc thành chữ: 545200000 -> "545,2 triệu CP", 85000 -> "85 nghìn CP", 900 -> "900 CP". */
export function fmtShares(x: Num): string {
  if (x == null) return "—";
  if (Math.abs(x) >= 1e9) return `${C2.format(x / 1e9)}${NBSP}tỷ CP`;
  if (Math.abs(x) >= 1e6) return `${C1.format(x / 1e6)}${NBSP}triệu CP`;
  if (Math.abs(x) >= 1e3) return `${C1.format(x / 1e3)}${NBSP}nghìn CP`;
  return `${P0.format(x)}${NBSP}CP`;
}

/** Số cổ phiếu tách [số, đơn vị] để đơn vị in nhỏ hơn: 8400000 -> ["8,4", "triệu cp"], 709340 -> ["709.340", "cp"]; thiếu -> ["—", ""]. */
export function sharesParts(x: Num): [string, string] {
  if (x == null) return ["—", ""];
  return Math.abs(x) >= 1e6 ? [C1.format(x / 1e6), "triệu cp"] : [P0.format(x), "cp"];
}

/** Tiền tách [số, đơn vị]: 393520000000 -> ["393,52", "tỷ đ"], 12500000 -> ["12,5", "triệu đ"], 850000 -> ["850.000", "đ"]; thiếu -> ["—", ""]. */
export function vndParts(vnd: Num): [string, string] {
  if (vnd == null) return ["—", ""];
  const a = Math.abs(vnd);
  if (a >= 1e9) return [C2.format(vnd / 1e9), "tỷ đ"];
  if (a >= 1e6) return [C2.format(vnd / 1e6), "triệu đ"];
  return [P0.format(vnd), "đ"];
}

/** Giờ:phút theo giờ Việt Nam của một thời điểm (Date hoặc chuỗi ISO có múi giờ): 02:14Z -> "09:14". Không cắt chuỗi ISO
 *  vì `Date.toISOString()` là giờ UTC. */
export function fmtClockVN(t: Date | string | null | undefined): string {
  if (t == null) return "—";
  const d = typeof t === "string" ? new Date(t) : t;
  if (Number.isNaN(d.getTime())) return "—";
  return CLOCK_VN.format(d);
}
const CLOCK_VN = new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit", hour12: false });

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

/** Giờ của tin trong popup chuông: hôm nay "14:45", ngày khác "27/12" (tin chỉ giữ 90 ngày nên không cần năm). */
export function fmtClockOrDayMonth(iso: string | null | undefined, now: Date = new Date()): string {
  if (!iso) return "—";
  return iso.slice(0, 10) === VN_DAY.format(now) ? iso.slice(11, 16) : `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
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

/** Sau `days` ngày tính từ hôm nay theo giờ Việt Nam: 0 -> "hôm nay", 1 -> "ngày mai", 2 -> "thứ Bảy 26/12". */
export function fmtDaysAhead(days: number, now: Date = new Date()): string {
  if (days <= 0) return "hôm nay";
  if (days === 1) return "ngày mai";
  const [y, m, d] = VN_DAY.format(now).split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + days));
  const wd = WEEKDAYS[t.getUTCDay()];
  return `${wd.charAt(0).toLowerCase() + wd.slice(1)} ${fmtDateShort(t.toISOString()).slice(0, 5)}`;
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

/** Tháng/năm từ ngày ISO: "2026-02-03" -> "02/2026" */
export function fmtMonthYear(iso: string): string {
  return `${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
}
