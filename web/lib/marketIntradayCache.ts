// Bản gần nhất của /api/market/indices-intraday (thẻ chỉ số ở Bảng giá, wyckoff/market_indices.py) để vẽ ngay khi
// quay lại trang, tải lại trang hoặc đăng nhập lại, trong lúc gọi số mới.
// - Dữ liệu thị trường công khai, không theo tài khoản, nên được giữ qua đăng xuất / đăng nhập (khác lib/paperTabCache.ts
//   chứa dữ liệu riêng của tài khoản, chỉ sống trong bộ nhớ).
// - Hai tầng: biến trong bộ nhớ (đổi trang trong app) và sessionStorage khóa `market_intraday_YYYY-MM-DD` theo ngày giờ
//   Việt Nam (tải lại trang, đăng nhập lại trong cùng tab). Ghi khóa ngày mới thì xóa khóa các ngày cũ.
// - Nguồn chính vẫn là server: server giữ nến cả ngày (đệm dùng chung) nên mỗi lần gọi trả đủ đường điểm từ đầu phiên,
//   bản cache chỉ để không phải chờ; số mới về thì thay toàn bộ, không nối.
import type { MarketIndices } from "./types";

const PREFIX = "market_intraday_";
let memory: MarketIndices | null = null;

/** Ngày giờ Việt Nam dạng YYYY-MM-DD (khóa lưu trữ, không phải chuỗi hiển thị). */
function vnDay(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(now);
}

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage;
  } catch {
    return null;    // trình duyệt chặn lưu trữ
  }
}

/** Bản trong bộ nhớ của tab trình duyệt (đổi trang trong app). Không đọc storage nên dùng được khi vẽ lần đầu. */
export function memoryMarketIndices(): MarketIndices | null {
  return typeof window === "undefined" ? null : memory;
}

/** Bản của hôm nay trong sessionStorage (sau khi tải lại trang, đăng nhập lại). Chỉ gọi ở trình duyệt, sau khi gắn. */
export function storedMarketIndices(): MarketIndices | null {
  if (memory) return memory;
  const s = storage();
  const raw = s?.getItem(PREFIX + vnDay());
  if (!raw) return null;
  try {
    const d = JSON.parse(raw) as MarketIndices;
    if (!Array.isArray(d?.indices)) return null;
    memory = d;
    return d;
  } catch {
    return null;
  }
}

export function rememberMarketIndices(d: MarketIndices) {
  memory = d;
  const s = storage();
  if (!s) return;
  const key = PREFIX + vnDay();
  try {
    for (let i = s.length - 1; i >= 0; i--) {
      const k = s.key(i);
      if (k && k.startsWith(PREFIX) && k !== key) s.removeItem(k);
    }
    s.setItem(key, JSON.stringify(d));
  } catch {
    /* đầy bộ nhớ: bỏ qua, vẫn còn bản trong bộ nhớ */
  }
}

// Gọi chung một yêu cầu cho mọi nơi cần số chỉ số trong phiên (thanh chỉ số trên cùng, trang VN-Index): yêu cầu đang
// chạy thì dùng lại, số mới về thì báo cho mọi nơi đang nghe, để thanh chỉ số và trang luôn cùng một bản số.
let inflight: Promise<MarketIndices> | null = null;
const listeners = new Set<(d: MarketIndices) => void>();

/** Tải `/api/market/indices-intraday` (gộp các lần gọi trùng), lưu bản mới và báo cho mọi nơi đang nghe. */
export function fetchMarketIndices(): Promise<MarketIndices> {
  if (inflight) return inflight;
  inflight = import("./api")
    .then(({ getMarketIndices }) => getMarketIndices())
    .then((d) => {
      rememberMarketIndices(d);
      for (const fn of listeners) fn(d);
      return d;
    })
    .finally(() => { inflight = null; });
  return inflight;
}

/** Nghe số mới của `fetchMarketIndices`; trả hàm bỏ nghe. */
export function subscribeMarketIndices(fn: (d: MarketIndices) => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}
