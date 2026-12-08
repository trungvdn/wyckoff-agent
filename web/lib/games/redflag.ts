// Thám Tử Báo Cáo Tài Chính (#103): chọn bộ hồ sơ, xáo phương án, tính điểm, cấp bậc, bằng chứng số liệu và biểu đồ
// đối chiếu cho từng dạng rủi ro. Hồ sơ hư cấu ở redflagCases.ts; mọi con số trong Bản tin Kiểm toán tính từ bảng của
// hồ sơ nên lời giải không lệch với số người chơi nhìn thấy. Điểm, kỷ lục, hồ sơ đã gặp chỉ lưu ở trình duyệt.
import { fmtDec1, fmtDec2, fmtInt, fmtPct } from "@/lib/format";
import {
  CASES, METRIC_LABEL, OPTION_TEXT, QUARTERS, type CaseKind, type MetricKey, type OptionId, type Quad, type RedFlagCase,
} from "./redflagCases";

export const ROUNDS = 5;
export const POINTS_PER_SOLVE = 15;
export const MAGNIFIER_COST = 3;
export const WARN_SECONDS = 10;

export type Option = { id: OptionId; text: string };
/** Một vụ trong lượt chơi: hồ sơ và 4 phương án đã xáo, khóa phím A–D theo thứ tự hiện. */
export type RoundCase = { c: RedFlagCase; options: Option[] };
export type CaseResult = {
  round: RoundCase;
  /** null: hết giờ chưa chọn */
  choice: OptionId | null;
  correct: boolean;
  usedMagnifier: boolean;
  /** Kính lúp lấy từ kho đã đổi ở cửa hàng Sảnh Gieo Hạt: không trừ điểm */
  freeLens?: boolean;
  /** Hạt Mầm nhận ở vụ này: đúng 15, dùng kính lúp (không có trong kho) thì trừ 3; sai hoặc hết giờ 0 */
  points: number;
  usedMs: number;
};

export const OPTION_KEYS = ["A", "B", "C", "D"] as const;

// ---------- Chọn bộ hồ sơ ----------

function shuffle<T>(xs: readonly T[]): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function makeRound(c: RedFlagCase): RoundCase {
  const ids: OptionId[] = shuffle([c.kind, ...c.distractors]);
  return { c, options: ids.map((id) => ({ id, text: OPTION_TEXT[id] })) };
}

/** 5 hồ sơ cho lượt mới: ưu tiên hồ sơ chưa gặp ở các lượt trước, thiếu thì bù bằng hồ sơ đã gặp lâu nhất. */
export function pickRun(seen: string[]): RoundCase[] {
  const fresh = shuffle(CASES.filter((c) => !seen.includes(c.id)));
  const old = seen.map((id) => CASES.find((c) => c.id === id)).filter((c): c is RedFlagCase => !!c);
  return shuffle([...fresh, ...old].slice(0, ROUNDS)).map(makeRound);
}

/** Chơi lại đúng 5 hồ sơ: đổi thứ tự vụ và thứ tự phương án. */
export function reshuffleRun(run: RoundCase[]): RoundCase[] {
  return shuffle(run.map((r) => r.c)).map(makeRound);
}

// ---------- Điểm và cấp bậc ----------

export function pointsFor(correct: boolean, usedMagnifier: boolean): number {
  return correct ? POINTS_PER_SOLVE - (usedMagnifier ? MAGNIFIER_COST : 0) : 0;
}

export type Rank = { title: string; hint: string };
/** Ba cấp bậc và số vụ phải phá trong một lượt để đạt. */
export const RANKS = [
  { title: "Tập sự", min: 0, need: "Mở khi vào điều tra" },
  { title: "Chuyên viên phân tích", min: 3, need: "Phá 3 vụ trong một lượt" },
  { title: "Kiểm toán trưởng", min: 5, need: "Phá trọn 5 vụ trong một lượt" },
] as const;
/** Cấp bậc theo số vụ phá được: 0–2, 3–4, 5. */
export function rankOf(solved: number): Rank {
  if (solved >= 5) return { title: RANKS[2].title, hint: "Phá trọn 5 vụ: không điểm mù nào lọt qua mắt bạn." };
  if (solved >= 3) return { title: RANKS[1].title, hint: "Phá 5 vụ để lên Kiểm toán trưởng." };
  return { title: RANKS[0].title, hint: `Phá ${3 - solved} vụ nữa để lên Chuyên viên phân tích.` };
}

// ---------- Số liệu ----------

const first = (q: Quad) => q[0];
const last = (q: Quad) => q[3];
const sum = (q: Quad) => q.reduce((a, b) => a + b, 0);
/** % thay đổi từ quý đầu tới quý cuối; mốc 0 thì không tính. */
export const changePct = (q: Quad): number | null => (q[0] === 0 ? null : ((q[3] - q[0]) / Math.abs(q[0])) * 100);
const ty = (v: number) => `${fmtInt(v)} tỷ`;
const pct1 = (v: number) => `${fmtDec1(v)}%`;
const times = (v: number) => `${fmtDec2(v)} lần`;
/** Mức tăng không dấu, dùng sau chữ "tăng": 85,0% */
const grew = (q: Quad) => `${fmtDec1(changePct(q) ?? 0)}%`;

function need(c: RedFlagCase, k: MetricKey): Quad {
  const q = c.data[k];
  if (!q) throw new Error(`Hồ sơ ${c.id} thiếu ${k}`);
  return q;
}

/** Biên lợi nhuận gộp từng quý, % */
export function grossMargin(c: RedFlagCase): Quad | null {
  const gp = c.data.grossProfit;
  const rev = c.data.revenue;
  return gp && rev ? (gp.map((v, i) => (v / rev[i]) * 100) as Quad) : null;
}

/** Hệ số thanh toán hiện hành từng quý (tài sản ngắn hạn / nợ ngắn hạn), lần */
export function currentRatio(c: RedFlagCase): Quad | null {
  const a = c.data.currentAssets;
  const l = c.data.currentLiabilities;
  return a && l ? (a.map((v, i) => v / l[i]) as Quad) : null;
}

/** Các dòng của bảng hồ sơ, theo thứ tự hiện; dòng tỷ lệ (biên gộp, thanh toán hiện hành) tính thêm khi có số. */
export type TableRow = { key: MetricKey | "grossMargin" | "currentRatio"; label: string; values: Quad; unit: "ty" | "pct" | "x"; suspect: boolean };
export type RowKey = TableRow["key"];

/** Dòng số liệu mỗi phương án nghi vấn nói tới: rê chuột hoặc focus vào phương án thì chiếu đèn các dòng này trên bảng hồ
 *  sơ để người chơi đối chiếu. Gắn theo câu chữ của phương án, không theo đáp án: phương án nhiễu cũng chiếu dòng của nó,
 *  nên đèn chiếu không lộ đáp án. Dòng không có trong hồ sơ đang mở thì bỏ qua; "Báo cáo sạch" không chiếu dòng nào. */
export const OPTION_ROWS: Record<OptionId, RowKey[]> = {
  "fake-profit": ["netIncome", "cfo"],
  inventory: ["inventory", "revenue"],
  "short-funding": ["shortDebt", "currentRatio"],
  "margin-decay": ["grossMargin", "otherIncome"],
  clean: [],
  sga: ["grossProfit", "netIncome"],
  "idle-cash": ["currentAssets"],
  "inventory-short": ["inventory"],
  "receivable-drop": ["receivables"],
  "revenue-collapse": ["revenue"],
  dividend: ["currentAssets", "currentLiabilities"],
};

const ROW_ORDER: MetricKey[] = [
  "revenue", "grossProfit", "otherIncome", "netIncome", "cfo", "receivables", "inventory", "shortDebt",
  "fixedAssets", "currentAssets", "currentLiabilities",
];

export function tableRows(c: RedFlagCase): TableRow[] {
  const rows: TableRow[] = [];
  for (const k of ROW_ORDER) {
    const values = c.data[k];
    if (!values) continue;
    rows.push({ key: k, label: METRIC_LABEL[k], values, unit: "ty", suspect: c.suspectRows.includes(k) });
    if (k === "grossProfit") {
      const m = grossMargin(c);
      if (m) rows.push({ key: "grossMargin", label: "Biên lợi nhuận gộp", values: m, unit: "pct", suspect: c.kind === "margin-decay" });
    }
  }
  const cr = currentRatio(c);
  if (cr) rows.push({ key: "currentRatio", label: "Hệ số thanh toán hiện hành", values: cr, unit: "x", suspect: c.kind === "short-funding" });
  return rows;
}

/** Nhóm chỉ tiêu trên tài liệu kiểm toán, theo thứ tự hiện. */
export const ROW_GROUPS: { title: string; keys: RowKey[] }[] = [
  { title: "Kết quả kinh doanh", keys: ["revenue", "grossProfit", "grossMargin", "otherIncome", "netIncome"] },
  { title: "Cân đối kế toán", keys: ["receivables", "inventory", "fixedAssets", "currentAssets", "shortDebt", "currentLiabilities"] },
  { title: "Lưu chuyển tiền tệ", keys: ["cfo"] },
  { title: "Chỉ số thanh toán", keys: ["currentRatio"] },
];

export function fmtCell(v: number, unit: TableRow["unit"]): string {
  return unit === "ty" ? fmtInt(v) : unit === "pct" ? pct1(v) : fmtDec2(v);
}

// ---------- Bằng chứng (Bản tin Kiểm toán) ----------

/** Các câu bằng chứng tính từ bảng của hồ sơ; câu đầu là bằng chứng chốt hạ. */
export function evidenceOf(c: RedFlagCase): string[] {
  const [q0, , , q3] = QUARTERS;
  switch (c.kind) {
    case "fake-profit": {
      const ni = need(c, "netIncome"), cfo = need(c, "cfo"), ar = need(c, "receivables"), rev = need(c, "revenue");
      return [
        `Lợi nhuận sau thuế tăng từ ${ty(first(ni))} lên ${ty(last(ni))} nhưng dòng tiền kinh doanh ${q3} là ${ty(last(cfo))}.`,
        `Cộng 4 quý: lợi nhuận sau thuế ${ty(sum(ni))}, dòng tiền kinh doanh ${ty(sum(cfo))}.`,
        `Khoản phải thu tăng ${grew(ar)} (${ty(first(ar))} → ${ty(last(ar))}), doanh thu chỉ tăng ${grew(rev)}.`,
      ];
    }
    case "inventory": {
      const inv = need(c, "inventory"), rev = need(c, "revenue"), debt = need(c, "shortDebt"), cfo = need(c, "cfo");
      return [
        `Hàng tồn kho tăng ${grew(inv)} (${ty(first(inv))} → ${ty(last(inv))}) trong khi doanh thu thay đổi ${fmtPct(changePct(rev))}.`,
        `Tồn kho bằng ${times(last(inv) / last(rev))} doanh thu một quý ở ${q3}, so với ${times(first(inv) / first(rev))} ở ${q0}.`,
        `Nợ vay ngắn hạn tăng thêm ${ty(last(debt) - first(debt))}, dòng tiền kinh doanh ${q3} là ${ty(last(cfo))}.`,
      ];
    }
    case "short-funding": {
      const cr = currentRatio(c)!, debt = need(c, "shortDebt"), fa = need(c, "fixedAssets"), cfo = need(c, "cfo");
      return [
        `Hệ số thanh toán hiện hành giảm từ ${times(first(cr))} xuống ${times(last(cr))} ở ${q3}.`,
        `Nợ vay ngắn hạn tăng thêm ${ty(last(debt) - first(debt))}, cùng lúc tài sản cố định tăng thêm ${ty(last(fa) - first(fa))}.`,
        `Dòng tiền kinh doanh cả 4 quý ${ty(sum(cfo))}, so với nợ vay ngắn hạn phải trả ${ty(last(debt))}.`,
      ];
    }
    case "margin-decay": {
      const gm = grossMargin(c)!, oi = need(c, "otherIncome"), ni = need(c, "netIncome"), gp = need(c, "grossProfit");
      return [
        `Biên lợi nhuận gộp giảm 4 quý liền, từ ${pct1(first(gm))} xuống ${pct1(last(gm))}.`,
        `Thu nhập khác ${q3} là ${ty(last(oi))}, bằng ${pct1((last(oi) / last(ni)) * 100)} lợi nhuận sau thuế của quý (${ty(last(ni))}).`,
        `Lợi nhuận sau thuế ${fmtPct(changePct(ni))} trong khi lợi nhuận gộp ${fmtPct(changePct(gp))}.`,
      ];
    }
    case "clean": {
      const rev = need(c, "revenue"), gm = grossMargin(c)!, cfo = need(c, "cfo"), ni = need(c, "netIncome"), debt = need(c, "shortDebt");
      return [
        `Cộng 4 quý: dòng tiền kinh doanh ${ty(sum(cfo))}, bằng ${times(sum(cfo) / sum(ni))} lợi nhuận sau thuế (${ty(sum(ni))}).`,
        `Doanh thu tăng ${grew(rev)}, biên lợi nhuận gộp mở rộng từ ${pct1(first(gm))} lên ${pct1(last(gm))}.`,
        `Nợ vay ngắn hạn giảm từ ${ty(first(debt))} xuống ${ty(last(debt))}.`,
      ];
    }
  }
}

// ---------- Biểu đồ đối chiếu và bài học ----------

/** Điểm của biểu đồ đối chiếu: số tỷ đồng của từng chỉ tiêu và các tỷ lệ của quý. */
export type ChartPoint = { period: string; label: string } & Partial<Record<MetricKey, number>> & { grossMargin?: number; currentRatio?: number };

export function chartPoints(c: RedFlagCase): ChartPoint[] {
  const gm = grossMargin(c);
  const cr = currentRatio(c);
  return QUARTERS.map((q, i) => {
    const p: ChartPoint = { period: q, label: q };
    for (const [k, v] of Object.entries(c.data) as [MetricKey, Quad][]) p[k] = v[i];
    if (gm) p.grossMargin = gm[i];
    if (cr) p.currentRatio = cr[i];
    return p;
  });
}

/** Chỉ số mấu chốt vẽ trên biểu đồ của từng dạng: cột theo trục trái (tỷ đồng), đường theo trục phải hoặc chung trục. */
export type ChartSpec = {
  title: string;
  bars: MetricKey[];
  line: { key: MetricKey | "grossMargin" | "currentRatio"; label: string; unit: "ty" | "pct" | "x"; shared?: boolean };
};

export const CHART_SPEC: Record<CaseKind, ChartSpec> = {
  "fake-profit": {
    title: "Lợi nhuận sau thuế đối chiếu dòng tiền kinh doanh",
    bars: ["netIncome", "cfo"],
    line: { key: "receivables", label: "Khoản phải thu", unit: "ty" },
  },
  inventory: {
    title: "Doanh thu đối chiếu hàng tồn kho",
    bars: ["revenue"],
    line: { key: "inventory", label: "Hàng tồn kho", unit: "ty", shared: true },
  },
  "short-funding": {
    title: "Nợ vay ngắn hạn, tài sản cố định và khả năng thanh toán",
    bars: ["shortDebt", "fixedAssets"],
    line: { key: "currentRatio", label: "Thanh toán hiện hành", unit: "x" },
  },
  "margin-decay": {
    title: "Lợi nhuận sau thuế, thu nhập khác và biên lợi nhuận gộp",
    bars: ["netIncome", "otherIncome"],
    line: { key: "grossMargin", label: "Biên lợi nhuận gộp", unit: "pct" },
  },
  clean: {
    title: "Lợi nhuận sau thuế, dòng tiền kinh doanh và biên lợi nhuận gộp",
    bars: ["netIncome", "cfo"],
    line: { key: "grossMargin", label: "Biên lợi nhuận gộp", unit: "pct" },
  },
};

/** Bài của khóa Phân tích cơ bản (`co-ban`) để đọc lại sau mỗi vụ. */
export const KIND_LESSON: Record<CaseKind, { id: string; title: string }> = {
  "fake-profit": { id: "4-2", title: "Bài 4.2 Lợi nhuận so với dòng tiền" },
  inventory: { id: "3-2", title: "Bài 3.2 Hàng tồn kho và khoản phải thu" },
  "short-funding": { id: "3-4", title: "Bài 3.4 Khả năng thanh toán" },
  "margin-decay": { id: "2-2", title: "Bài 2.2 Giá vốn và biên lợi nhuận gộp" },
  clean: { id: "6-2", title: "Bài 6.2 Dấu hiệu cảnh báo" },
};

export const KIND_NAME: Record<CaseKind, string> = {
  "fake-profit": "Lợi nhuận không đi kèm tiền",
  inventory: "Tồn kho phình to",
  "short-funding": "Lệch kỳ hạn vốn",
  "margin-decay": "Lợi nhuận không bền vững",
  clean: "Báo cáo sạch",
};

/** Nhãn ngắn loại Red-Flag trên thẻ tổng kết. */
export const KIND_TAG: Record<CaseKind, string> = {
  "fake-profit": "Lệch pha dòng tiền",
  inventory: "Rủi ro hàng tồn kho",
  "short-funding": "Áp lực nợ ngắn hạn",
  "margin-decay": "Lợi nhuận kém bền vững",
  clean: "Báo cáo sạch",
};

// ---------- Lưu ở trình duyệt ----------

const BEST_KEY = "mamola.redflag.best";
const SEEN_KEY = "mamola.redflag.seen";
const SOLVED_KEY = "mamola.redflag.solved";

/** Số vụ phá được nhiều nhất trong một lượt, để mở khóa huy hiệu. Người chơi cũ chỉ có kỷ lục điểm thì suy ra mức tối
 *  thiểu chắc chắn đã đạt (mỗi vụ tối đa 15 điểm). */
export function readBestSolved(): number {
  try {
    const saved = Number(window.localStorage.getItem(SOLVED_KEY)) || 0;
    return Math.min(ROUNDS, Math.max(saved, Math.ceil(readBest() / POINTS_PER_SOLVE)));
  } catch {
    return 0;
  }
}

export function saveBestSolved(solved: number): void {
  try {
    window.localStorage.setItem(SOLVED_KEY, String(Math.max(readBestSolved(), solved)));
  } catch {
    // Trình duyệt chặn lưu: huy hiệu chỉ tính trong lượt này
  }
}

export function readSeen(): string[] {
  try {
    const xs = JSON.parse(window.localStorage.getItem(SEEN_KEY) ?? "[]");
    return Array.isArray(xs) ? xs.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

/** Ghi hồ sơ vừa gặp vào cuối danh sách (gặp lâu nhất đứng đầu). */
export function markSeen(ids: string[]): void {
  try {
    const all = [...readSeen().filter((x) => !ids.includes(x)), ...ids].slice(-CASES.length);
    window.localStorage.setItem(SEEN_KEY, JSON.stringify(all));
  } catch {
    // Trình duyệt chặn lưu: lượt sau có thể gặp lại hồ sơ cũ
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
    // Trình duyệt chặn lưu: kỷ lục chỉ còn trong lượt này
  }
  return best;
}
