// Dữ liệu đã tải của các tab Đầu tư giả lập (Bảng giá, Đặt lệnh, Danh mục, Sổ lệnh, Tài sản, Lịch sử), theo tài khoản (`?tai-khoan=`, "" là Tập luyện).
// Quay lại tab đã xem thì loading.tsx hiện ngay bản này (0ms) trong lúc server tải số mới, thay cho 3 dòng skeleton làm
// trang co lại; số mới về thì thay bản cache. Chỉ sống trong bộ nhớ của tab trình duyệt: đăng nhập, đăng xuất đều tải lại
// toàn trang (LoginForm, LogoutButton) nên người sau không thấy số của người trước. Bản quá CACHE_MS thì bỏ.
import type { PaperAssetPeriod, PaperAssets, PaperBoard, PaperBoardGroup, PaperHistory, PaperOrder, PaperOverview, PaperPortfolio } from "./types";

/** Tab Tài sản: bản cache là kỳ đang chọn gần nhất; tải lần đầu theo kỳ mặc định. */
export const PAPER_ASSETS_DEFAULT_PERIOD: PaperAssetPeriod = "all";

/** Tab Bảng giá: tải lần đầu theo nhóm mặc định. */
export const PAPER_BOARD_DEFAULT_GROUP: PaperBoardGroup = "vn30";

export type PaperTabData = { board: PaperBoard; overview: PaperOverview; portfolio: PaperPortfolio; orders: PaperOrder[]; history: PaperHistory; assets: PaperAssets };
export type PaperTab = keyof PaperTabData;

const CACHE_MS = 10 * 60_000;
const store = new Map<string, { at: number; data: unknown }>();
const key = (tab: PaperTab, account: string | null) => `${tab}|${account ?? ""}`;

export function rememberPaperTab<T extends PaperTab>(tab: T, account: string | null, data: PaperTabData[T]) {
  // View dựng từ chính bản cache (loading.tsx) ghi lại cùng dữ liệu: không làm mới mốc giờ, hạn CACHE_MS tính từ lần tải thật
  if (store.get(key(tab, account))?.data === data) return;
  store.set(key(tab, account), { at: Date.now(), data });
}

export function cachedPaperTab<T extends PaperTab>(tab: T, account: string | null): PaperTabData[T] | null {
  const hit = store.get(key(tab, account));
  if (!hit) return null;
  if (Date.now() - hit.at > CACHE_MS) {
    store.delete(key(tab, account));
    return null;
  }
  return hit.data as PaperTabData[T];
}
