// Cân Định Giá: Đắt Hay Rẻ? (#103): chọn bộ 5 doanh nghiệp, điểm, cấp bậc, PEG và so sánh từng chỉ số với ngành.
// Doanh nghiệp hư cấu ở valuationCases.ts; mọi con số trong bảng giải thích tính từ `metrics` của chính tình huống.
// Kỷ lục, tình huống đã gặp chỉ lưu ở trình duyệt; Hạt Mầm cộng vào ví chung ở server (lib/games/arcade.ts).
import { fmtDec2, fmtGrowth, fmtInt, fmtMultiple, fmtRate } from "@/lib/format";
import { CASES, type Metric, type MetricKey, type ValuationCase, type Verdict } from "./valuationCases";

export const ROUNDS = 5;
export const POINTS_PER_CORRECT = 10;
/** Thưởng hoàn thành đủ 5 doanh nghiệp (không tính khi chơi lại bộ đã biết đáp án) */
export const COMPLETION_BONUS = 10;
export const MAX_SEEDS = ROUNDS * POINTS_PER_CORRECT + COMPLETION_BONUS;
export const WARN_SECONDS = 10;

export type CaseResult = {
  c: ValuationCase;
  /** null: hết giờ chưa chọn */
  choice: Verdict | null;
  correct: boolean;
  points: number;
  usedMs: number;
};

// ---------- Kết luận ----------

export const VERDICTS: { id: Verdict; label: string; short: string; key: string }[] = [
  { id: "UNDERVALUED", label: "RẺ — HẤP DẪN", short: "Rẻ", key: "1" },
  { id: "FAIR", label: "HỢP LÝ — TÍCH SẢN", short: "Hợp lý", key: "2" },
  { id: "OVERVALUED", label: "ĐẮT — BONG BÓNG", short: "Đắt", key: "3" },
];
export const VERDICT_SHORT: Record<Verdict, string> = { UNDERVALUED: "Rẻ", FAIR: "Hợp lý", OVERVALUED: "Đắt" };
/** Độ nghiêng của cân: -1 đĩa Giá trị (trái) nặng hơn, 0 cân bằng, 1 đĩa Giá (phải) nặng hơn. */
export const VERDICT_TILT: Record<Verdict, -1 | 0 | 1> = { UNDERVALUED: -1, FAIR: 0, OVERVALUED: 1 };
/** Token màu của từng kết luận */
export const VERDICT_TONE: Record<Verdict, { text: string; bg: string; soft: string; border: string; fill: string }> = {
  UNDERVALUED: { text: "text-verdict-cheap", bg: "bg-verdict-cheap", soft: "bg-verdict-cheap/12", border: "border-verdict-cheap", fill: "fill-verdict-cheap" },
  FAIR: { text: "text-verdict-fair", bg: "bg-verdict-fair", soft: "bg-verdict-fair/12", border: "border-verdict-fair", fill: "fill-verdict-fair" },
  OVERVALUED: { text: "text-verdict-rich", bg: "bg-verdict-rich", soft: "bg-verdict-rich/12", border: "border-verdict-rich", fill: "fill-verdict-rich" },
};

// ---------- Chỉ số ----------

export const METRIC_ORDER: MetricKey[] = ["pe", "pb", "epsGrowth", "roe"];
export const METRIC_INFO: Record<MetricKey, { label: string; hint: string; fmt: (x: number) => string; lowerIsCheaper: boolean }> = {
  pe: { label: "P/E", hint: "Hệ số giá/lãi", fmt: fmtMultiple, lowerIsCheaper: true },
  pb: { label: "P/B", hint: "Giá/Giá trị sổ sách", fmt: fmtMultiple, lowerIsCheaper: true },
  epsGrowth: { label: "Tăng trưởng EPS", hint: "Lợi nhuận mỗi năm", fmt: fmtGrowth, lowerIsCheaper: false },
  roe: { label: "ROE", hint: "Hiệu quả sinh lời", fmt: fmtRate, lowerIsCheaper: false },
};

const isPct = (key: MetricKey) => key === "epsGrowth" || key === "roe";

/** Vị trí chấm doanh nghiệp trên thanh đo tương quan (0–100, ngành ở 50). P/E, P/B theo tỷ lệ với ngành (gấp 4 lần
 *  chạm mép), tăng trưởng và ROE theo chênh lệch điểm % (30 điểm chạm mép). */
export function benchPos(key: MetricKey, m: Metric): number {
  const t = isPct(key)
    ? (m.value - m.industry) / 30
    : m.value > 0 && m.industry > 0 ? Math.log(m.value / m.industry) / Math.log(4) : 0;
  return 50 + Math.max(-1, Math.min(1, t)) * 44;
}

/** Badge dễ hiểu cho người mới: "Cao gấp 3,33x ngành", "Dưới giá trị sổ sách", "Lợi nhuận sụt giảm"... */
export function badgeOf(key: MetricKey, m: Metric): string {
  if (key === "pb" && m.value < 1) return "Dưới giá trị sổ sách";
  if (key === "epsGrowth" && m.value < 0) return "Lợi nhuận sụt giảm";
  if (compareOf(key, m) === "near") return "Ngang ngành";
  if (isPct(key)) {
    const gap = fmtRate(Math.abs(m.value - m.industry)).replace("%", " điểm %");
    if (key === "epsGrowth") return `${m.value > m.industry ? "Nhanh" : "Chậm"} hơn ngành ${gap}`;
    return `${m.value > m.industry ? "Cao" : "Thấp"} hơn ngành ${gap}`;
  }
  const ratio = m.value / m.industry;
  return ratio > 1 ? `Cao gấp ${fmtMultiple(Math.round(ratio * 100) / 100)} ngành` : `Thấp hơn ngành ${fmtInt((1 - ratio) * 100)}%`;
}

export type Compare = "above" | "near" | "below";
/** So với ngành: lệch dưới 10% (hoặc 2 điểm % với chỉ số tính bằng %) là ngang ngành. */
export function compareOf(key: MetricKey, m: Metric): Compare {
  const pct = key === "epsGrowth" || key === "roe";
  const gap = m.value - m.industry;
  const near = pct ? Math.abs(gap) <= 2 : Math.abs(gap) <= Math.abs(m.industry) * 0.1;
  return near ? "near" : gap > 0 ? "above" : "below";
}

/** Chỉ số này đang "kéo" định giá về phía rẻ (good), đắt (bad) hay trung tính so với ngành. */
export function leanOf(key: MetricKey, m: Metric): "good" | "bad" | "neutral" {
  const cmp = compareOf(key, m);
  if (cmp === "near") return "neutral";
  const higher = cmp === "above";
  return higher === !METRIC_INFO[key].lowerIsCheaper ? "good" : "bad";
}

/** PEG = P/E ÷ tăng trưởng EPS (%); tăng trưởng không dương thì không tính. Tình huống có `core` (lãi bất thường) tính
 *  trên lợi nhuận cốt lõi. Ngoại lệ có chủ đích với quy tắc "giao diện không tự tính": số của doanh nghiệp hư cấu dựng
 *  để học, không phải số nghiệp vụ hay dữ liệu thị trường. */
function pegLine(pe: number, growth: number): string {
  if (growth <= 0) return `PEG không tính được: lợi nhuận đang giảm (${fmtGrowth(growth)}/năm), nên riêng P/E không đủ để kết luận đắt hay rẻ.`;
  const peg = pe / growth;
  const band = peg < 0.5 ? "dưới 0,5: món hời tăng trưởng" : peg < 1 ? "dưới 1: hấp dẫn" : peg <= 1.5 ? "quanh 1: hợp lý" : peg <= 2 ? "trên 1,5: bắt đầu đắt" : "trên 2: kỳ vọng quá cao";
  return `PEG = ${fmtMultiple(pe).replace("x", "")} ÷ ${fmtRate(growth).replace("%", "")} = ${fmtDec2(peg)}, ${band}.`;
}

export function pegText(c: ValuationCase): string {
  const { pe, epsGrowth } = c.metrics;
  if (!c.core) return pegLine(pe.value, epsGrowth.value);
  const reported = epsGrowth.value > 0 ? fmtDec2(pe.value / epsGrowth.value) : "—";
  const head = `PEG trên số báo cáo (${reported}) là ảo vì lãi một lần. Tính trên lợi nhuận cốt lõi: P/E ${fmtMultiple(c.core.pe)}, lợi nhuận ${fmtGrowth(c.core.epsGrowth)}/năm`;
  return c.core.epsGrowth > 0 ? `${head}, ${pegLine(c.core.pe, c.core.epsGrowth)}` : `${head}, nên PEG không tính được và P/E thật cao hơn ngành.`;
}

// ---------- Chọn bộ tình huống ----------

function shuffle<T>(xs: readonly T[]): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** 5 doanh nghiệp cho lượt mới: ưu tiên tình huống chưa gặp, thiếu thì bù bằng tình huống gặp lâu nhất. */
export function pickRun(seen: string[]): ValuationCase[] {
  const fresh = shuffle(CASES.filter((c) => !seen.includes(c.id)));
  const old = seen.map((id) => CASES.find((c) => c.id === id)).filter((c): c is ValuationCase => !!c);
  return shuffle([...fresh, ...old].slice(0, ROUNDS));
}

export const reshuffleRun = (run: ValuationCase[]) => shuffle(run);

// ---------- Cấp bậc ----------

export type Rank = { title: string; hint: string };
export function rankOf(correct: number): Rank {
  if (correct >= 5) return { title: "Bậc thầy định giá", hint: "Cân đúng cả 5 doanh nghiệp: không bẫy giá rẻ nào lọt qua." };
  if (correct >= 3) return { title: "Nhà phân tích giá trị", hint: "Cân đúng cả 5 để lên Bậc thầy định giá." };
  return { title: "Người mua theo P/E", hint: `Đúng thêm ${3 - correct} doanh nghiệp để lên Nhà phân tích giá trị.` };
}

// ---------- Lưu ở trình duyệt ----------

const BEST_KEY = "mamola.valuation.best";
const SEEN_KEY = "mamola.valuation.seen";

export function readSeen(): string[] {
  try {
    const xs = JSON.parse(window.localStorage.getItem(SEEN_KEY) ?? "[]");
    return Array.isArray(xs) ? xs.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function markSeen(ids: string[]): void {
  try {
    const all = [...readSeen().filter((x) => !ids.includes(x)), ...ids].slice(-CASES.length);
    window.localStorage.setItem(SEEN_KEY, JSON.stringify(all));
  } catch {
    // Trình duyệt chặn lưu: lượt sau có thể gặp lại tình huống cũ
  }
}

export function readBest(): number {
  try {
    return Number(window.localStorage.getItem(BEST_KEY)) || 0;
  } catch {
    return 0;
  }
}

export function saveBest(score: number): number {
  const best = Math.max(readBest(), score);
  try {
    window.localStorage.setItem(BEST_KEY, String(best));
  } catch {
    // Trình duyệt chặn lưu
  }
  return best;
}
