// Cache phía trình duyệt cho cột trái trang Phương pháp Wyckoff (ProWatchlist): "Theo dõi" (`/api/watchlist`) và các danh sách
// khác (`/api/watchlist/lists/{id}`: VN30, Nắm giữ, danh mục tự tạo, ngành). Stale-while-revalidate: có bản đã tải thì hiện ngay, quá FRESH_MS mới tải lại ở nền; lời gọi
// đang chạy được dùng chung (chuyển tab, đổi mã liên tục không gửi trùng). Chỉ sống trong bộ nhớ của tab trình duyệt:
// đăng nhập, đăng xuất đều tải lại toàn trang (LoginForm, LogoutButton) và LogoutButton còn gọi `clearWatchlistCache`,
// nên người sau không thấy danh sách của người trước. Thêm, xóa mã theo dõi hoặc đổi Nắm giữ thì bỏ bản
// "Theo dõi", "Nắm giữ" (`onWatchlistChanged` ở lib/api.ts). Bản quá MAX_AGE_MS thì không hiện nữa (về skeleton).
import { useCallback, useEffect, useSyncExternalStore } from "react";
import { ApiError, getSymbolList, getWatchlist, onWatchlistChanged } from "./api";
import type { SymbolList } from "./types";

/** Id ở `/api/watchlist/lists`; "watch" là Theo dõi, có route riêng */
export type ListSource = string;

/** Dưới mốc này không tải lại khi mở lại tab, đổi mã. Server tính lại sau mỗi phiên đồng bộ nên 1 phút là đủ mới. */
const FRESH_MS = 60_000;
/** Quá mốc này bản cũ không hiện nữa (tab để lâu): tải lại từ đầu với skeleton. */
const MAX_AGE_MS = 30 * 60_000;
/** Lỗi mạng hoặc lỗi máy chủ (5xx): thử lại một lần sau chừng này. */
const RETRY_MS = 1_500;

const ERROR_TEXT = "Không tải được danh sách mã.";

export type ListState = {
  data: SymbolList | null;
  /** Lỗi khi chưa có bản nào để hiện (hiện thông báo kèm Thử lại). */
  error: string | null;
  /** Tải lại ở nền không được trong khi vẫn đang hiện bản cũ (mốc `at`). */
  staleError: string | null;
  at: number;
  loading: boolean;
};

type Slot = ListState & { inflight: Promise<void> | null; gen: number; controller: AbortController | null };

const EMPTY: ListState = { data: null, error: null, staleError: null, at: 0, loading: false };

function blank(): Slot {
  return { ...EMPTY, inflight: null, gen: 0, controller: null };
}

const slots = new Map<ListSource, Slot>();
// Ảnh chụp không đổi tham chiếu giữa hai lần thay đổi (useSyncExternalStore so bằng ===)
const snapshots = new Map<ListSource, ListState>();
const listeners = new Set<() => void>();
/** Số chỗ đang hiện từng danh sách: chỉ làm mới ở nền danh sách có người xem */
const viewers = new Map<ListSource, number>();

function slot(source: ListSource): Slot {
  let s = slots.get(source);
  if (!s) slots.set(source, (s = blank()));
  return s;
}

function emit(source: ListSource) {
  const s = slot(source);
  snapshots.set(source, { data: s.data, error: s.error, staleError: s.staleError, at: s.at, loading: s.loading });
  for (const fn of listeners) fn();
}

const errorText = (err: unknown) => (err instanceof ApiError ? err.message : ERROR_TEXT);

const transient = (err: unknown) => !(err instanceof ApiError) || err.status >= 500;
const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    const t = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => { clearTimeout(t); resolve(); }, { once: true });
  });

function fetchList(source: ListSource, signal: AbortSignal, priority: "low" | "auto") {
  return source === "watch" ? getWatchlist({ signal, priority }) : getSymbolList(source, { signal, priority });
}

/** Tải (hoặc dùng lại lời gọi đang chạy). `force`: bỏ qua FRESH_MS. `background`: ưu tiên thấp (tải trước). */
export function loadList(source: ListSource, { force = false, background = false }: { force?: boolean; background?: boolean } = {}): Promise<void> {
  const s = slot(source);
  if (s.inflight) return s.inflight;
  if (!force && s.data !== null && Date.now() - s.at < FRESH_MS) return Promise.resolve();
  const gen = s.gen;
  const controller = new AbortController();
  s.controller = controller;
  s.loading = true;
  emit(source);
  const run = async () => {
    for (let attempt = 0; ; attempt++) {
      try {
        const data = await fetchList(source, controller.signal, background ? "low" : "auto");
        if (s.gen !== gen) return;   // bị bỏ (đổi dữ liệu, đăng xuất) trong lúc chờ: bản này đã cũ
        Object.assign(s, { data, at: Date.now(), error: null, staleError: null });
        return;
      } catch (err) {
        if (s.gen !== gen || controller.signal.aborted) return;
        if (attempt === 0 && transient(err)) {
          await sleep(RETRY_MS, controller.signal);
          if (s.gen !== gen || controller.signal.aborted) return;
          continue;
        }
        const msg = errorText(err);
        if (s.data === null) s.error = msg;
        else s.staleError = msg;
        return;
      }
    }
  };
  const p = run().finally(() => {
    if (s.inflight !== p) return;   // đã có lời gọi mới thay chỗ
    s.inflight = null;
    s.controller = null;
    s.loading = false;
    emit(source);
  });
  s.inflight = p;
  return p;
}

/** Dữ liệu đã đổi: bản đang có vẫn hiện (không skeleton) nhưng tải lại ngay nếu có người đang xem. Lời gọi đang chạy
 *  (trả về bản trước khi đổi) bị bỏ kết quả. */
export function invalidateList(source: ListSource) {
  const s = slot(source);
  s.gen += 1;
  s.at = 0;
  s.controller?.abort();
  s.inflight = null;
  s.controller = null;
  s.loading = false;
  emit(source);
  if (viewers.get(source)) void loadList(source);
}

/** Bỏ mọi bản (đăng xuất, đổi tài khoản). */
export function clearWatchlistCache() {
  for (const [source, s] of slots) {
    s.controller?.abort();
    s.gen += 1;   // lời gọi còn chạy của bản cũ không ghi được nữa
    slots.set(source, { ...blank(), gen: s.gen });
    emit(source);
  }
  rememberSource(null);
}

if (typeof window !== "undefined") {
  onWatchlistChanged(() => {
    for (const source of ["watch", "held"]) invalidateList(source);
  });
  // Quay lại tab trình duyệt sau một lúc: làm mới bản đã cũ của các danh sách đang có người xem
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible") return;
    for (const [source, n] of viewers) if (n > 0 && slot(source).data !== null) void loadList(source);
  });
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

/** Trạng thái một danh sách; `enabled` thì tự tải (bản còn mới thì không gọi). Bản quá MAX_AGE_MS coi như chưa có. */
export function useListCache(source: ListSource, enabled = true): ListState & { retry: () => void } {
  const snap = useSyncExternalStore(subscribe, () => snapshots.get(source) ?? EMPTY, () => EMPTY);
  useEffect(() => {
    if (!enabled) return;
    viewers.set(source, (viewers.get(source) ?? 0) + 1);
    const s = slot(source);
    if (s.data !== null && Date.now() - s.at > MAX_AGE_MS) {
      Object.assign(s, { data: null, at: 0, staleError: null });
      emit(source);
    }
    void loadList(source);
    return () => { viewers.set(source, (viewers.get(source) ?? 1) - 1); };
  }, [source, enabled]);
  const retry = useCallback(() => {
    const s = slot(source);
    s.error = null;
    s.staleError = null;
    void loadList(source, { force: true });
  }, [source]);
  return { ...snap, retry };
}

// Danh sách đã chọn, nhớ trên trình duyệt này để lần sau mở lại đúng danh sách. Chỉ là id (vn30, held, my-12...), không có mã nào.
const SELECTED_KEY = "wyckoff:pro:list";
let selected: ListSource | null | undefined;

function selectedSource(): ListSource | null {
  if (selected === undefined) {
    try {
      selected = window.localStorage.getItem(SELECTED_KEY);
    } catch {
      selected = null;
    }
  }
  return selected ?? null;
}

export function rememberSource(source: ListSource | null) {
  selected = source;
  try {
    if (source === null) window.localStorage.removeItem(SELECTED_KEY);
    else window.localStorage.setItem(SELECTED_KEY, source);
  } catch {
    // Trình duyệt chặn lưu: vẫn nhớ trong tab đang mở
  }
  for (const fn of listeners) fn();
}

/** Danh sách đang chọn; null là chưa chọn. */
export const useSelectedSource = () => useSyncExternalStore(subscribe, selectedSource, () => null);
