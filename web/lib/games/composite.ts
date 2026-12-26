// Thám tử Composite Man (#103): câu hỏi từng bước, lời khuyên sau ván và kỷ lục ở trình duyệt. Bộ sinh biểu đồ, luật chấm ở
// compositeCases.ts. Hạt Mầm cộng vào ví chung ở server (lib/games/arcade.ts, trần PLAY_MAX["composite"] = 50 ở wyckoff/arcade.py).
import { fmtDec1 } from "@/lib/format";
import { reasonOf, type Case } from "./compositeCases";

/** Bản luật ghi ở `detail` của lượt chơi, để sau này đổi luật thì tách được kỷ lục cũ */
export const RULES = 1;
/** Thời gian mỗi vụ, chỉ trừ lúc đang chọn */
export const CASE_MS = 45_000;

export const ASK = [
  { title: "Nến nào là SC?", hint: "Cao trào bán: bán tháo dồn dập rồi giá ngừng giảm." },
  { title: "Nến nào là AR?", hint: "Nơi nhịp hồi mạnh đầu tiên sau SC dừng lại." },
  { title: "Nến nào là ST?", hint: "Giá về kiểm tra đáy SC khi người bán đã thưa." },
  { title: "Có Spring không, ở nến nào?", hint: "Thủng hỗ trợ rồi lấy lại được." },
];
/** Hết giờ: dòng dưới tiêu đề, theo vụ có Spring hay không */
export const OUT_HINT = { spring: "Bốn dấu đúng đã hiện trên biểu đồ.", none: "Vụ này chưa có Spring, ba dấu kia đã hiện." };
/** Mọi dòng có thể hiện dưới câu hỏi: ô câu hỏi chừa chỗ theo dòng dài nhất */
export const HINTS = [...ASK.map((a) => a.hint), OUT_HINT.spring, OUT_HINT.none];
/** Lời khuyên cho bước hay lỡ nhất của ván */
export const TIPS = [
  "Với SC, đừng dừng ở nến đỏ to nhất. Hãy hỏi: sau nến đó giá có ngừng rơi không?",
  "Với AR, tìm chỗ nhịp hồi dừng lại, không tìm nến tăng mạnh nhất.",
  "Với ST, kiểm hai điều: giá đã về sát đáy SC chưa, và khối lượng có nhỏ hơn hẳn SC không?",
  "Với Spring, nhìn các phiên sau cú thủng. Có đóng cửa trở lại trên hỗ trợ thì mới là Spring.",
];

export const reason = (k: Case, step: number, bar: number) => reasonOf(k, step, bar, fmtDec1);

const BEST_KEY = "paper2pro.composite.best";

export function readBest(): number {
  try {
    const v = Number(localStorage.getItem(BEST_KEY));
    return Number.isFinite(v) && v > 0 ? v : 0;
  } catch {
    return 0;
  }
}

export function saveBest(v: number): number {
  const best = Math.max(readBest(), v);
  try {
    localStorage.setItem(BEST_KEY, String(best));
  } catch {
    /* trình duyệt chặn localStorage: bỏ qua */
  }
  return best;
}
