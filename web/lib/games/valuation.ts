// Cân Định Giá: Đắt Hay Rẻ? (#103): nhãn, màu, cách hiện số, danh hiệu và phần lưu ở trình duyệt. Doanh nghiệp và luật cân
// ở valuationCases.ts. Kỷ lục, khách đã gặp chỉ lưu ở trình duyệt; Hạt Mầm cộng vào ví chung ở server (lib/games/arcade.ts).
import { fmtGrowth, fmtMultiple, fmtRate } from "@/lib/format";
import { CASES, ROUNDS, SEEDS_PER_SPROUT, SPROUTS, type MetricKey, type ValuationCase, type Verdict } from "./valuationCases";

/** Thưởng khi tiếp đủ 5 khách */
export const COMPLETION_BONUS = 10;
export const MAX_SEEDS = ROUNDS * SPROUTS * SEEDS_PER_SPROUT + COMPLETION_BONUS;

export type CaseResult = { c: ValuationCase; choice: Verdict; truth: Verdict; correct: boolean; seeds: number; opened: number };

/** Ba kết luận theo thứ tự trên mặt cân, màu lấy từ token verdict-* */
export const VERDICTS: { id: Verdict; label: string; key: string; color: string; button: string; text: string }[] = [
  { id: "UNDERVALUED", label: "Rẻ", key: "1", color: "var(--color-verdict-cheap)", button: "bg-verdict-cheap", text: "text-verdict-cheap" },
  { id: "FAIR", label: "Hợp lý", key: "2", color: "var(--color-verdict-fair)", button: "bg-verdict-fair", text: "text-verdict-fair" },
  { id: "OVERVALUED", label: "Đắt", key: "3", color: "var(--color-verdict-rich)", button: "bg-verdict-rich", text: "text-verdict-rich" },
];
export const verdictMeta = (v: Verdict) => VERDICTS.find((x) => x.id === v) ?? VERDICTS[1];

const times = (x: number) => fmtMultiple(x).replace("x", " lần");
const METRIC: Record<MetricKey, { label: string; tag: string; fmt: (x: number) => string }> = {
  pe: { label: "P/E", tag: "P/E", fmt: fmtMultiple },
  pb: { label: "P/B", tag: "P/B", fmt: fmtMultiple },
  growth: { label: "Tăng trưởng", tag: "TT", fmt: fmtGrowth },
  roe: { label: "ROE", tag: "ROE", fmt: fmtRate },
  debt: { label: "Nợ vay", tag: "Nợ", fmt: times },
  cash: { label: "Tiền thật", tag: "Tiền", fmt: times },
};
const BANK: Partial<typeof METRIC> = {
  debt: { label: "Nợ xấu", tag: "Nợ", fmt: fmtRate },
  cash: { label: "Dự phòng", tag: "DP", fmt: fmtRate },
};
/** Tên, chữ khắc trên quả cân và cách hiện số của một chỉ số */
export const metricMeta = (c: ValuationCase, k: MetricKey) => (c.bank && BANK[k]) || METRIC[k];

export function rankOf(correct: number): string {
  if (correct >= 5) return "Bậc thầy định giá";
  if (correct >= 3) return "Nhà phân tích giá trị";
  return "Người mua theo P/E";
}

// Khóa riêng cho luật tự tay cân (23/12/2026): điểm của luật cũ không so được
const BEST_KEY = "mamola.valuation.best2";
const SEEN_KEY = "mamola.valuation.seen2";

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
    // Trình duyệt chặn lưu: lượt sau có thể gặp lại khách cũ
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
