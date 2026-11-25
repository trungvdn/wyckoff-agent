// Tìm mã theo mã hoặc tên công ty cho ô tìm cổ phiếu (#90). Chạy ở trình duyệt trên danh sách `/api/symbols`.
// Không phân biệt dấu, hoa thường. Thứ tự: đúng mã, mã bắt đầu bằng chữ gõ, tên có từ bắt đầu bằng chữ gõ, tên chứa
// chữ gõ; cùng nhóm xếp theo mã A-Z. Không xếp theo tiêu chí "tốt" nào.
import type { SymbolItem } from "./types";

/** "Hòa Phát" -> "hoa phat": bỏ dấu, đ -> d, chữ thường, gộp khoảng trắng. */
export function fold(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function rank(item: SymbolItem, q: string): number | null {
  const sym = item.symbol.toLowerCase();
  if (sym === q) return 0;
  if (sym.startsWith(q)) return 1;
  const texts = [item.alias, item.name].filter((t): t is string => !!t).map((t) => ` ${fold(t)}`);
  if (texts.some((t) => t.includes(` ${q}`))) return 2;
  if (texts.some((t) => t.includes(q))) return 3;
  return null;
}

export function searchSymbols(items: SymbolItem[], query: string, limit = 8): SymbolItem[] {
  const q = fold(query);
  if (!q) return [];
  return items
    .map((item) => ({ item, r: rank(item, q) }))
    .filter((x): x is { item: SymbolItem; r: number } => x.r != null)
    .sort((a, b) => a.r - b.r || a.item.symbol.localeCompare(b.item.symbol))
    .slice(0, limit)
    .map((x) => x.item);
}
