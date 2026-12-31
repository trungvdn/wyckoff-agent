// Giá trực tiếp đang hiện ở đầu biểu đồ trang Đặt lệnh, chuyển sang dòng của mã đó ở cột mã để hai chỗ luôn cùng số. Để ngoài state
// của trang: giá đổi 3 giây một lần chỉ vẽ lại cột mã, không vẽ lại phiếu lệnh và khay dưới.
import type { ShownQuote } from "@/lib/livePrice";

export interface QuoteStore { get: () => ShownQuote | null; set: (q: ShownQuote | null) => void; subscribe: (f: () => void) => () => void }

export function createQuoteStore(): QuoteStore {
  let cur: ShownQuote | null = null;
  const subs = new Set<() => void>();
  return {
    get: () => cur,
    set: (q) => {
      if (cur?.symbol === q?.symbol && cur?.price === q?.price && cur?.pct === q?.pct && cur?.state === q?.state) return;
      cur = q;
      for (const f of subs) f();
    },
    subscribe: (f) => { subs.add(f); return () => { subs.delete(f); }; },
  };
}
