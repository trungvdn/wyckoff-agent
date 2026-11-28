// Bộ nhớ đệm số liệu của ba tab Thị trường (VN-Index, Vĩ mô Việt Nam, Thế giới): tải trước khi trang rảnh, để bấm sang tab
// khác là có số ngay (components/market/MarketTabShell.tsx). Chỉ nằm trong trình duyệt, mất khi tải lại trang.
import { getMacro, getMarket } from "@/lib/api";
import type { MacroOverview, MarketOverview } from "@/lib/types";

export type MarketTab = "index" | "vn" | "world";
export type MarketTabData = { index: MarketOverview; vn: MacroOverview; world: MacroOverview };

/** Số liệu tính theo phiên, quá hạn này thì tải lại khi mở tab. */
const TTL_MS = 5 * 60_000;

type Entry = { at: number; data?: unknown; promise?: Promise<unknown> };
const entries = new Map<MarketTab, Entry>();

const fetchTab = (tab: MarketTab): Promise<unknown> =>
  tab === "index" ? getMarket() : getMacro(tab === "vn" ? "vn" : "world");

/** Số liệu còn mới của tab, hoặc null (chưa tải hoặc quá hạn). */
export function freshMarketTab<T extends MarketTab>(tab: T): MarketTabData[T] | null {
  const e = entries.get(tab);
  return e?.data !== undefined && Date.now() - e.at < TTL_MS ? (e.data as MarketTabData[T]) : null;
}

/** Tải số liệu của tab; đang tải dở hoặc còn mới thì dùng lại, không gọi API thêm. */
export function loadMarketTab<T extends MarketTab>(tab: T): Promise<MarketTabData[T]> {
  const e = entries.get(tab);
  if (e?.promise) return e.promise as Promise<MarketTabData[T]>;
  if (e?.data !== undefined && Date.now() - e.at < TTL_MS) return Promise.resolve(e.data as MarketTabData[T]);
  const entry: Entry = { at: 0 };
  entry.promise = fetchTab(tab)
    .then((data) => {
      entry.data = data;
      entry.at = Date.now();
      return data;
    })
    .finally(() => {
      entry.promise = undefined;
      if (entry.data === undefined) entries.delete(tab); // lỗi: lần sau thử lại
    });
  entries.set(tab, entry);
  return entry.promise as Promise<MarketTabData[T]>;
}
