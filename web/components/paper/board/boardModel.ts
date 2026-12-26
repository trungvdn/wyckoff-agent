// Bộ lọc, sắp xếp và kiểu dùng chung của Bảng giá (docs/paper-trading.md#bảng-giá). Chỉ chọn và xếp dòng trên số do server
// trả, không tính chỉ số nào.
import { fold } from "@/lib/symbolSearch";
import type { PaperBoardRow, PaperPriceState, PaperSide } from "@/lib/types";
import { PRICE_STATE_CLS } from "../labels";

export type BoardMode = "focus" | "full" | "map";
export type Send = (symbol: string, side?: PaperSide, price?: number) => void;

export const tone = (s: PaperPriceState | null | undefined) => (s ? PRICE_STATE_CLS[s] : "text-fg");

export type BoardFilter = "all" | "up" | "down" | "ref" | "limit" | "volume" | "foreign_buy" | "foreign_sell";
type FilterDef = { id: BoardFilter; label: string; title?: string; test: (r: PaperBoardRow) => boolean };

/** Lọc nhanh. Trừ "Tất cả", mọi bộ lọc bỏ mã còn giá phiên cũ để không trộn biến động của hai phiên khác nhau. */
export const FILTERS: FilterDef[] = [
  { id: "all", label: "Tất cả", test: () => true },
  { id: "up", label: "Tăng", test: (r) => r.price_state === "up" || r.price_state === "ceiling" },
  { id: "down", label: "Giảm", test: (r) => r.price_state === "down" || r.price_state === "floor" },
  { id: "ref", label: "Đứng giá", test: (r) => r.price_state === "ref" },
  { id: "limit", label: "Trần, sàn", test: (r) => r.price_state === "ceiling" || r.price_state === "floor" },
  { id: "volume", label: "KL vượt TB20", title: "Tổng khối lượng đã vượt trung bình 20 phiên", test: (r) => (r.volume_pct ?? 0) > 100 },
  { id: "foreign_buy", label: "NN mua ròng", title: "Nước ngoài mua nhiều hơn bán trong phiên", test: (r) => (r.foreign_net ?? 0) > 0 },
  { id: "foreign_sell", label: "NN bán ròng", title: "Nước ngoài bán nhiều hơn mua trong phiên", test: (r) => (r.foreign_net ?? 0) < 0 },
];
export const passes = (f: FilterDef, r: PaperBoardRow) => f.id === "all" || (!r.stale && f.test(r));

export type SortKey = "symbol" | "price" | "change_pct" | "volume" | "volume_pct" | "foreign_net";
export type Sort = { key: SortKey; desc: boolean };

export function pickRows(rows: PaperBoardRow[], filter: BoardFilter, query: string, sort: Sort): PaperBoardRow[] {
  const f = FILTERS.find((x) => x.id === filter) ?? FILTERS[0];
  const q = fold(query.trim());
  const hit = rows.filter((r) => passes(f, r) && (!q || fold(r.symbol).startsWith(q) || (r.name != null && fold(r.name).includes(q))));
  const dir = sort.desc ? -1 : 1;
  return hit.sort((a, b) => {
    if (sort.key === "symbol") return a.symbol.localeCompare(b.symbol) * dir;
    const x = a[sort.key];
    const y = b[sort.key];
    if (x == null || y == null) return x == null && y == null ? a.symbol.localeCompare(b.symbol) : x == null ? 1 : -1;   // thiếu số luôn ở cuối
    return x === y ? a.symbol.localeCompare(b.symbol) : (x < y ? -1 : 1) * dir;
  });
}

/** Tên ngắn cho cột mã: bỏ loại hình doanh nghiệp ở đầu và cuối. "Công ty Cổ phần Tập đoàn Hòa Phát" -> "Tập đoàn Hòa Phát". */
export const shortName = (name: string | null) =>
  (name ?? "").replace(/^(?:(?:Tổng Công ty Cổ phần|Tổng Công ty|Công ty Cổ phần|Công ty TNHH|CTCP|Ngân hàng Thương mại Cổ phần|Ngân hàng TMCP)\s+(?:[-–]\s+)?)+/i, "").replace(/\s+[-–]\s+(Công ty Cổ phần|CTCP)$/i, "");
