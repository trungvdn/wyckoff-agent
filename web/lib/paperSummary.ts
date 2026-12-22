// Tài khoản Đầu tư giả lập cho ô số dư ở thanh trên cùng (components/account/PaperAccountChip.tsx). `getPaper` (lib/api.ts)
// giao mọi kết quả tải được ở trình duyệt vào đây, nên khi trang Đặt lệnh, Tài sản hỏi lại số liệu thì ô số dư đổi theo cùng
// một bản số, không gọi API thêm. Chỉ sống trong bộ nhớ của tab: đăng nhập, đăng xuất đều tải lại toàn trang. Không import React:
// lib/api.ts dùng cả ở server component; hook nằm ở lib/usePaperSummary.ts.
import type { PaperOverview } from "./types";

type Entry = { seq: number; at: number; data: PaperOverview };
const store = new Map<string, Entry>();
const listeners = new Set<() => void>();
const key = (account?: string | null) => account ?? "";
let seq = 0;

/** Số thứ tự của một lần gọi, lấy lúc bắt đầu gọi: câu trả lời về muộn hơn bản mới không ghi đè. */
export const nextPaperSeq = () => ++seq;

export function publishPaper(account: string | null | undefined, n: number, data: PaperOverview) {
  if (typeof window === "undefined") return;   // server dùng chung bộ nhớ giữa các người dùng: không giữ gì
  const prev = store.get(key(account));
  if (prev && prev.seq > n) return;
  store.set(key(account), { seq: n, at: Date.now(), data });
  listeners.forEach((f) => f());
}

/** Tuổi của bản đang có (ms); chưa có thì vô hạn. */
export const paperAge = (account: string | null) => Date.now() - (store.get(key(account))?.at ?? -Infinity);

export const paperSummary = (account: string | null): PaperOverview | null => store.get(key(account))?.data ?? null;

export const subscribePaper = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
