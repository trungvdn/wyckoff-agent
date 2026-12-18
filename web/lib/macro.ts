// Định dạng số vĩ mô (#83): giá trị theo đơn vị, kỳ theo tần suất, thay đổi theo loại và câu mô tả diễn biến.
// Mọi con số do API tính (wyckoff/macro_view.py); ở đây chỉ chọn cách viết.
import { fmtDate, fmtDec1, fmtDec2, fmtInt, fmtPct2 } from "@/lib/format";
import type { MacroChangeKind, MacroDataReason, MacroFreq, MacroIndicator } from "@/lib/types";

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

/** Giá trị cho trục và nhãn biểu đồ: không kèm đơn vị, "triệu USD" theo tỷ USD. */
export function macroAxis(v: number, unit: string): string {
  if (unit === "triệu USD") return fmtDec2(v / 1000);
  if (unit === "VND" || unit === "tỷ USD") return fmtInt(v);
  if (unit === "điểm") return fmtDec1(v);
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

/** Nhóm của chỉ số ở tab Chỉ số và bộ lọc Lịch công bố. Chỉ là cách xếp cho dễ tìm, không tính gì. */
export type MacroGroup = "rates" | "growth" | "trade";

const GROUP_OF: Record<string, MacroGroup> = {
  vn_refi_rate: "rates", vn_rediscount_rate: "rates", vn_interbank_on: "rates", vn_interbank_1w: "rates",
  vn_interbank_1m: "rates", vn_deposit_12m: "rates", vn_central_rate: "rates", vn_usd_avg: "rates",
  us_fed_rate: "rates", us_3m: "rates", us_2y: "rates", us_10y: "rates", usd_broad: "rates", eur_usd: "rates",
  usd_cny: "rates", usd_jpy: "rates", fomc: "rates",
  vn_cpi_yoy: "growth", vn_gdp_yoy: "growth", us_cpi_yoy: "growth", us_cpi_index: "growth", us_unrate: "growth",
  vn_exports: "trade", vn_imports: "trade", vn_trade_balance: "trade", vn_trade: "trade", vn_pmi: "trade", brent: "trade", wti: "trade", vix: "trade",
};

/** Tên nhóm theo vùng: nhóm thứ ba của Thế giới là hàng hóa và tâm lý thị trường (dầu, VIX). */
export const GROUP_LABEL: Record<"vn" | "world", Record<MacroGroup, string>> = {
  vn: { rates: "Lãi suất & Tỷ giá", growth: "Tăng trưởng & Lạm phát", trade: "Thương mại & Sản xuất" },
  world: { rates: "Lãi suất & Tỷ giá", growth: "Tăng trưởng & Lạm phát", trade: "Hàng hóa & Tâm lý" },
};

export const GROUP_ORDER: MacroGroup[] = ["rates", "growth", "trade"];

/** Nhóm của chỉ số hoặc dòng lịch (theo mã dòng lịch rồi tới mã thẻ); chỉ số mới chưa xếp thì vào nhóm cuối. */
export const macroGroup = (key: string | null | undefined): MacroGroup => (key && GROUP_OF[key]) || "trade";

/** Mức chú ý thường dành cho một kỳ công bố (3 cao, 2 vừa), xếp cố định theo loại số liệu như các lịch kinh tế quen
 *  thuộc: quyết định lãi suất, CPI, GDP cao; thương mại, PMI, việc làm vừa. Không phải số do engine tính. */
const IMPACT: Record<string, 2 | 3> = {
  vn_refi_rate: 3, fomc: 3, vn_cpi_yoy: 3, vn_gdp_yoy: 3, us_cpi_yoy: 3,
  vn_trade: 2, vn_pmi: 2, us_unrate: 2,
};
export const macroImpact = (item: string): 1 | 2 | 3 => IMPACT[item] ?? 1;
export const IMPACT_LABEL = { 1: "Tác động thấp", 2: "Tác động vừa", 3: "Tác động cao" } as const;
export const IMPACT_SHORT = { 1: "Thấp", 2: "Vừa", 3: "Cao" } as const;

/** Chuỗi có mốc 0 ý nghĩa (tăng trưởng so cùng kỳ, cán cân): biểu đồ kẻ đường tham chiếu 0 và luôn gồm mốc này. */
export const macroZeroRef = (key: string) => key.endsWith("_yoy") || key === "vn_trade_balance";

/** Kỳ dữ liệu mới nhất theo tháng hoặc quý trong các thẻ (bỏ chỉ số theo ngày): "Tháng 10/2026". */
export function macroLatestPeriod(cards: MacroIndicator[]): string | null {
  const periodic = cards.filter((c) => c.latest && c.freq !== "D");
  if (!periodic.length) return null;
  const top = periodic.reduce((a, b) => ((b.latest!.period > a.latest!.period) ? b : a));
  return macroPeriodLong(top.latest!.period, top.freq);
}

/** Giá trị tách số và đơn vị để đơn vị in nhỏ hơn: `{ num: "5,09", unit: "%" }`, `{ num: "25.659", unit: "đ" }`. */
export function macroParts(v: number | null | undefined, unit: string): { num: string; unit: string } {
  if (v == null) return { num: "—", unit: "" };
  if (unit === "triệu USD") return { num: fmtDec2(v / 1000), unit: "tỷ USD" };
  if (unit === "tỷ USD") return { num: fmtDec1(v), unit: "tỷ USD" };
  if (unit === "%") return { num: fmtDec2(v), unit: "%" };
  if (unit === "VND") return { num: fmtInt(v), unit: "đ" };
  if (unit === "chỉ số") return { num: fmtDec2(v), unit: "" };
  return { num: fmtDec2(v), unit };
}

/** Thay đổi đổi sang bps (điểm cơ bản) cho lãi suất: -0,5 điểm % -> "-50 bps". */
export const macroBps = (c: number | null | undefined) => (c == null ? "—" : `${c > 0 ? "+" : ""}${fmtInt(Math.round(c * 100))} bps`);

/** Chỉ số lãi suất (đơn vị %/năm, thay đổi theo điểm %): kèm bps. */
export const macroIsRate = (key: string) => GROUP_OF[key] === "rates" && !["vn_central_rate", "vn_usd_avg"].includes(key);

/** Kiểu biểu đồ theo bản chất chỉ số (Vĩ mô Việt Nam): lãi suất điều hành bậc thang, tỷ giá vùng, GDP và xuất nhập khẩu
 *  cột, cán cân cột hai phía quanh 0, PMI đường quanh ngưỡng 50, còn lại đường. */
export type MacroChartKind = "step" | "area" | "column" | "diverging" | "threshold" | "line";
export function macroChartKind(c: { key: string; step: boolean }): MacroChartKind {
  if (c.step) return "step";
  if (c.key === "vn_pmi") return "threshold";
  if (c.key === "vn_trade_balance") return "diverging";
  if (c.key === "vn_gdp_yoy" || c.key === "vn_exports" || c.key === "vn_imports") return "column";
  if (c.key === "vn_central_rate" || c.key === "vn_usd_avg") return "area";
  return "line";
}

/** Ngưỡng có ý nghĩa của chỉ số (PMI 50), null khi không có. */
export const macroThreshold = (key: string) => (key === "vn_pmi" ? 50 : null);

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
/** Lớp màu theo nhóm (token `--color-macro-grp-*`). */
export const PILLAR_TONE: Record<MacroPillarKey, { text: string; bg: string; border: string }> = {
  growth: { text: "text-macro-grp-growth", bg: "bg-macro-grp-growth", border: "border-t-macro-grp-growth" },
  inflation: { text: "text-macro-grp-price", bg: "bg-macro-grp-price", border: "border-t-macro-grp-price" },
  monetary: { text: "text-macro-grp-money", bg: "bg-macro-grp-money", border: "border-t-macro-grp-money" },
  fx: { text: "text-macro-grp-trade", bg: "bg-macro-grp-trade", border: "border-t-macro-grp-trade" },
};

/** So sánh nhanh theo ngữ cảnh: các chuỗi thường đặt cạnh chỉ số đang xem. Giao diện chỉ hiện mục có số. */
export const QUICK_COMPARE: Record<string, string[]> = {
  vn_cpi_yoy: ["vn_refi_rate", "vn_central_rate", "vn_pmi", "vnindex"],
  vn_exports: ["vn_imports", "vn_trade_balance", "vn_central_rate"],
  vn_imports: ["vn_exports", "vn_trade_balance", "vn_central_rate"],
  vn_trade_balance: ["vn_exports", "vn_imports", "vn_central_rate"],
  vn_gdp_yoy: ["vn_pmi", "vn_cpi_yoy", "vnindex"],
  vn_pmi: ["vn_gdp_yoy", "vn_cpi_yoy", "vn_exports", "vnindex"],
  vn_refi_rate: ["vn_cpi_yoy", "vn_interbank_on", "vnindex"],
  vn_interbank_on: ["vn_refi_rate", "vn_central_rate", "vnindex"],
  vn_central_rate: ["vn_usd_avg", "vn_exports", "vn_imports", "vnindex"],
  vn_usd_avg: ["vn_central_rate", "vn_trade_balance", "vnindex"],
};

/** Điểm của chuỗi so sánh áp dụng tại kỳ `period`: điểm gần nhất không sau tháng đó (chuỗi quý so với chuỗi tháng
 *  thì tháng giữa quý dùng số quý trước). Trả kèm kỳ thật để ghi chú khi khác kỳ đang xem. */
export function macroAsOf<T extends { period: string }>(points: T[], period: string): T | null {
  const m = period.slice(0, 7);
  let hit: T | null = null;
  for (const p of points) {
    if (p.period.slice(0, 7) <= m) hit = p;
    else break;
  }
  return hit;
}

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

/* ─────────────── Ngữ nghĩa từng chỉ số (V5 18/12/2026): một nơi cho kiểu vẽ, chú giải, ngưỡng, trục ─────────────── */

/** Họ số liệu để quyết định hai chuỗi có được chung trục: cùng đơn vị chưa đủ (PMI và VN-Index đều "điểm" nhưng một
 *  bên là chỉ số khuếch tán quanh 50, một bên là chỉ số giá cổ phiếu hàng nghìn điểm). Chung trục chỉ khi cùng họ, cùng
 *  đơn vị và cùng cỡ số. */
type Family = "rate_pct" | "usd_flow" | "fx" | "diffusion" | "equity" | "other";
const FAMILY: Record<string, Family> = {
  vn_refi_rate: "rate_pct", vn_rediscount_rate: "rate_pct", vn_interbank_on: "rate_pct", vn_interbank_1w: "rate_pct",
  vn_interbank_1m: "rate_pct", vn_deposit_12m: "rate_pct", vn_cpi_yoy: "rate_pct", vn_gdp_yoy: "rate_pct",
  vn_exports: "usd_flow", vn_imports: "usd_flow", vn_trade_balance: "usd_flow",
  vn_central_rate: "fx", vn_usd_avg: "fx", vn_pmi: "diffusion", vnindex: "equity",
};
export const macroFamily = (key: string): Family => FAMILY[key] ?? "other";

/** Cỡ số của chuỗi: giá trị tuyệt đối lớn nhất (0 khi trống). */
const magnitude = (values: (number | null | undefined)[]) => values.reduce<number>((m, v) => (v == null ? m : Math.max(m, Math.abs(v))), 0);

/** Hai chuỗi đặt chung một trục giá trị gốc khi: cùng đơn vị, cùng họ số liệu và cỡ số không lệch quá 4 lần (CPI 3%
 *  với lãi suất 4,5% chung trục được; xuất khẩu 65 tỷ với cán cân 4 tỷ USD thì tách để cán cân không bị ép dẹt).
 *
 *  macroSharedAxis({key:"vn_pmi",unit:"điểm"},[52],{key:"vnindex",unit:"điểm"},[1650]) === false */
export function macroSharedAxis(a: { key: string; unit: string }, av: (number | null | undefined)[],
  b: { key: string; unit: string }, bv: (number | null | undefined)[]): boolean {
  if (a.unit !== b.unit || macroFamily(a.key) !== macroFamily(b.key) || macroFamily(a.key) === "other") return false;
  const [ma, mb] = [magnitude(av), magnitude(bv)];
  if (!ma || !mb) return true;
  return Math.max(ma, mb) / Math.min(ma, mb) <= 4;
}

export type LegendItem = { tone: "macro" | "macro-low" | "macro-dim"; shape: "fill" | "soft"; label: string };

/** Chú giải theo chỉ số và phép biến đổi. So kỳ trước, so cùng kỳ là Tăng / Giảm với mọi chỉ số; cán cân số gốc là
 *  Thặng dư / Thâm hụt; PMI số gốc là Mở rộng / Thu hẹp quanh ngưỡng 50; chuỗi khác không có chú giải màu. */
export function macroLegend(key: string, transform: string | null | undefined, kind: MacroChartKind): LegendItem[] {
  if (transform === "prev" || transform === "yoy") {
    return [{ tone: "macro", shape: "fill", label: "Tăng" }, { tone: "macro-low", shape: "fill", label: "Giảm" }];
  }
  if (transform) return [];
  if (key === "vn_trade_balance") {
    return [{ tone: "macro", shape: "fill", label: "Thặng dư" }, { tone: "macro-low", shape: "fill", label: "Thâm hụt" }];
  }
  if (kind === "threshold") {
    return [{ tone: "macro", shape: "soft", label: "Trên 50: mở rộng" }, { tone: "macro-low", shape: "soft", label: "Dưới 50: thu hẹp" }];
  }
  if (kind === "diverging") {
    return [{ tone: "macro", shape: "fill", label: "Dương" }, { tone: "macro-low", shape: "fill", label: "Âm" }];
  }
  return [];
}
