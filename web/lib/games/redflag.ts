// Thám Tử Báo Cáo Tài Chính (#103): nhãn, câu giải thích, danh hiệu và phần lưu ở trình duyệt. Luật và hồ sơ ở
// redflagCases.ts. Mọi con số trong lời giải tính từ bảng của hồ sơ nên không lệch với số người chơi nhìn thấy.
import { fmtDec1, fmtInt } from "@/lib/format";
import { CASES, ROUNDS, change, changePct, isProof, total, type CaseKind, type RedFlagCase, type RowKey } from "./redflagCases";

/** Bản luật, gửi kèm lượt chơi để kỷ lục và bảng xếp hạng không lẫn với luật cũ (REDFLAG_RULES ở wyckoff/arcade.py). */
export const RULES = 2;
export const WARN_SECONDS = 10;
export const QUARTERS = ["Q4/25", "Q1/26", "Q2/26", "Q3/26"] as const;

/** Tên gọi dễ hiểu trên bảng và tên dòng đó trên báo cáo tài chính thật. */
export const ROWS: Record<RowKey, { label: string; formal: string }> = {
  rev: { label: "Doanh thu", formal: "Doanh thu thuần" },
  gp: { label: "Lợi nhuận gộp", formal: "Lợi nhuận gộp" },
  oi: { label: "Lãi bán tài sản", formal: "Thu nhập khác" },
  ni: { label: "Lợi nhuận sau thuế", formal: "Lợi nhuận sau thuế" },
  cfo: { label: "Dòng tiền kinh doanh", formal: "Lưu chuyển tiền thuần từ hoạt động kinh doanh" },
  ar: { label: "Khách còn nợ", formal: "Phải thu của khách hàng" },
  inv: { label: "Hàng tồn kho", formal: "Hàng tồn kho" },
  fa: { label: "Tài sản dài hạn", formal: "Tài sản dài hạn" },
  sd: { label: "Vay ngắn hạn", formal: "Vay và nợ thuê tài chính ngắn hạn" },
  ld: { label: "Vay dài hạn", formal: "Vay và nợ thuê tài chính dài hạn" },
};

export const GROUPS: { title: string; rows: RowKey[] }[] = [
  { title: "Kết quả kinh doanh", rows: ["rev", "gp", "oi", "ni"] },
  { title: "Dòng tiền", rows: ["cfo"] },
  { title: "Cân đối kế toán", rows: ["ar", "inv", "fa", "sd", "ld"] },
];

/** Năm kết luận giống nhau ở mọi vụ, và bài của khóa Phân tích cơ bản để đọc lại. */
export const VERDICT: Record<CaseKind, { label: string; lesson: { id: string; title: string } }> = {
  "fake-profit": { label: "Lãi chưa thu được tiền", lesson: { id: "4-2", title: "Bài 4.2 Lợi nhuận so với dòng tiền" } },
  inventory: { label: "Hàng ế trong kho", lesson: { id: "3-2", title: "Bài 3.2 Hàng tồn kho và khoản phải thu" } },
  "short-funding": { label: "Vay ngắn hạn nuôi tài sản dài hạn", lesson: { id: "3-4", title: "Bài 3.4 Khả năng thanh toán" } },
  "one-off": { label: "Lãi nhờ bán tài sản", lesson: { id: "2-2", title: "Bài 2.2 Giá vốn và biên lợi nhuận gộp" } },
  clean: { label: "Hồ sơ sạch, không có án", lesson: { id: "6-2", title: "Bài 6.2 Dấu hiệu cảnh báo" } },
};

export const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
const ty = (v: number) => `${fmtInt(Math.abs(v))} tỷ`;
const pct = (v: number) => `${fmtDec1(Math.abs(v))}%`;
/** Số tỷ đồng có dấu: +320 tỷ, -45 tỷ, 0 tỷ */
export const signedTy = (v: number) => `${v > 0 ? "+" : ""}${fmtInt(v)} tỷ`;

export type CaseResult = {
  c: RedFlagCase;
  /** null: hết giờ chưa kết luận */
  choice: CaseKind | null;
  /** Các dòng đang ghim lúc kết luận */
  pins: RowKey[];
  correct: boolean;
  /** Kết luận đúng và hai dòng đã ghim chứng minh được */
  proof: boolean;
  points: number;
};

/** Vì sao: câu bằng chứng tính từ bảng của hồ sơ. */
export function explain(c: RedFlagCase): string {
  const d = c.data;
  switch (c.kind) {
    case "fake-profit":
      return `Khách còn nợ tăng ${pct(changePct(d.ar))}, doanh thu chỉ tăng ${pct(changePct(d.rev))}. Cộng bốn quý, công ty báo lãi ${ty(total(d.ni))} nhưng kinh doanh lại hụt ${ty(total(d.cfo))} tiền.`;
    case "inventory": {
      const rev = changePct(d.rev);
      const sales = Math.abs(rev) < 3 ? "gần như đứng yên" : `chỉ ${rev > 0 ? "tăng" : "giảm"} ${pct(rev)}`;
      return `Hàng tồn kho tăng ${pct(changePct(d.inv))} trong khi doanh thu ${sales}. Tiền biến thành hàng nằm trong kho, bốn quý hụt ${ty(total(d.cfo))}.`;
    }
    case "short-funding":
      return `Tài sản dài hạn tăng ${ty(change(d.fa))}, và vay ngắn hạn tăng ${ty(change(d.sd))} để trả cho phần đó. Tài sản thu tiền về trong nhiều năm, còn nợ phải trả trong một năm.`;
    case "one-off":
      return `Lợi nhuận gộp giảm ${ty(change(d.gp))} mà lợi nhuận sau thuế vẫn tăng ${ty(change(d.ni))}. Phần bù vào là lãi bán tài sản, riêng quý cuối là ${ty(d.oi[3])}.`;
    case "clean":
      return `Bốn quý lãi ${ty(total(d.ni))} và thu về ${ty(total(d.cfo))} tiền từ kinh doanh: lãi đi cùng tiền thật.`;
  }
}

/** Nhận xét phần bằng chứng của người chơi; null khi đã đúng cả kết luận lẫn bằng chứng. */
export function proofNote(r: CaseResult): { text: string; showPair: boolean } | null {
  if (r.proof) return null;
  const [a, b] = r.c.proofs[0].map((k) => lower(ROWS[k].label));
  const pair = `Cặp nên ghim: ${a} và ${b}.`;
  if (r.correct) return { text: `Kết luận đúng, nhưng hai dòng bạn ghim chưa chứng minh được. ${pair}`, showPair: true };
  if (r.choice == null) return { text: `Bạn chưa kịp đóng dấu. ${pair}`, showPair: true };
  const said = `Bạn kết luận: ${lower(VERDICT[r.choice].label)}.`;
  return isProof(r.c, r.pins)
    ? { text: `${said} Bạn đã ghim trúng bằng chứng, chỉ đọc nhầm ý nghĩa.`, showPair: false }
    : { text: `${said} ${pair}`, showPair: true };
}

// ---------- Tổng kết ----------

/** Danh hiệu theo số vụ kết luận đúng: 0–2, 3–4, 5. */
export function rankOf(solved: number): string {
  return solved >= ROUNDS ? "Kiểm toán trưởng" : solved >= 3 ? "Chuyên viên phân tích" : "Tập sự";
}

/** Người chơi hay ghim dòng của báo cáo nào, và một lời khuyên theo thói quen đó. */
export function habitOf(results: readonly CaseResult[]): { rows: { title: string; count: number; share: number }[]; tip: string } {
  const pins = results.flatMap((r) => r.pins);
  const rows = GROUPS.map((g) => {
    const count = pins.filter((p) => g.rows.includes(p)).length;
    return { title: g.title, count, share: pins.length ? count / pins.length : 0 };
  });
  const miss = results.find((r) => !r.proof);
  const tip = !pins.length ? "Lượt này bạn chưa ghim dòng nào. Lượt sau thử đặt lợi nhuận cạnh dòng tiền trước."
    : rows[0].share > 0.6 ? "Bạn nhìn nhiều vào kết quả kinh doanh. Vấn đề thường để lại dấu ở cân đối kế toán và dòng tiền."
      : rows[1].count === 0 ? "Bạn chưa lần nào ghim dòng tiền. Đặt nó cạnh lợi nhuận là phép thử nhanh nhất."
        : miss ? `Vụ nên xem lại: ${miss.c.name}, ${lower(VERDICT[miss.c.kind].lesson.title)}.`
          : "Bạn đối chiếu đều các báo cáo và ghim trúng mọi bằng chứng.";
  return { rows, tip };
}

// ---------- Lưu ở trình duyệt ----------

// Khóa mới, tách khỏi điểm và hồ sơ của luật cũ (mamola.redflag.best, .seen, .solved)
const BEST_KEY = "mamola.redflag.best2";
const SEEN_KEY = "mamola.redflag.seen2";

export function readSeen(): string[] {
  try {
    const xs: unknown = JSON.parse(window.localStorage.getItem(SEEN_KEY) ?? "[]");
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
