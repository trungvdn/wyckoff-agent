// Cache phía trình duyệt cho cột trái Wyckoff Workspace (WorkspaceWatchlist): "Theo dõi" (`/api/watchlist`) và VN30
// (`/api/watchlist/vn30`). Stale-while-revalidate: có bản đã tải thì hiện ngay, quá FRESH_MS mới tải lại ở nền; lời gọi
// đang chạy được dùng chung (chuyển tab, đổi mã liên tục không gửi trùng). Chỉ sống trong bộ nhớ của tab trình duyệt:
// đăng nhập, đăng xuất đều tải lại toàn trang (LoginForm, LogoutButton) và LogoutButton còn gọi `clearWatchlistCache`,
// nên người sau không thấy danh sách của người trước. Thêm, xóa mã theo dõi hoặc đổi Nắm giữ (cờ `held`) thì bỏ bản
// "Theo dõi" (`onWatchlistChanged` ở lib/api.ts). Bản quá MAX_AGE_MS thì không hiện nữa (về skeleton).
import { useCallback, useEffect, useSyncExternalStore } from "react";
import { ApiError, getVn30, getWatchlist, onWatchlistChanged } from "./api";
import type { Vn30, Watchlist } from "./types";

export type ListSource = "watch" | "vn30";
type ListData = { watch: Watchlist; vn30: Vn30 };

/** Dưới mốc này không tải lại khi mở lại tab, đổi mã. Server tính lại sau mỗi phiên đồng bộ nên 1 phút là đủ mới. */
const FRESH_MS = 60_000;
/** Quá mốc này bản cũ không hiện nữa (tab để lâu): tải lại từ đầu với skeleton. */
const MAX_AGE_MS = 30 * 60_000;
/** Lỗi mạng hoặc lỗi máy chủ (5xx): thử lại một lần sau chừng này. */
const RETRY_MS = 1_500;

const ERROR_TEXT: Record<ListSource, string> = {
  watch: "Không tải được danh sách theo dõi.",
  vn30: "Không tải được danh sách VN30.",
};

export type ListState<T> = {
  data: T | null;
  /** Lỗi khi chưa có bản nào để hiện (hiện thông báo kèm Thử lại). */
  error: string | null;
  /** Tải lại ở nền không được trong khi vẫn đang hiện bản cũ (mốc `at`). */
  staleError: string | null;
  at: number;
  loading: boolean;
};

type Slot = ListState<unknown> & { inflight: Promise<void> | null; gen: number; controller: AbortController | null };

const EMPTY: ListState<never> = { data: null, error: null, staleError: null, at: 0, loading: false };

function blank(): Slot {
  return { ...EMPTY, inflight: null, gen: 0, controller: null };
}

const slots: Record<ListSource, Slot> = { watch: blank(), vn30: blank() };
// Ảnh chụp không đổi tham chiếu giữa hai lần thay đổi (useSyncExternalStore so bằng ===)
const snapshots: Record<ListSource, ListState<unknown>> = { watch: EMPTY, vn30: EMPTY };
const listeners = new Set<() => void>();

function emit(source: ListSource) {
  const s = slots[source];
  snapshots[source] = { data: s.data, error: s.error, staleError: s.staleError, at: s.at, loading: s.loading };
  for (const fn of listeners) fn();
}

function errorText(source: ListSource, err: unknown): string {
  return err instanceof ApiError ? err.message : ERROR_TEXT[source];
}

const transient = (err: unknown) => !(err instanceof ApiError) || err.status >= 500;
const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    const t = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => { clearTimeout(t); resolve(); }, { once: true });
  });

function fetchList(source: ListSource, signal: AbortSignal, priority: "low" | "auto") {
  return source === "watch" ? getWatchlist({ signal, priority }) : getVn30({ signal, priority });
}

/** Tải (hoặc dùng lại lời gọi đang chạy). `force`: bỏ qua FRESH_MS. `background`: ưu tiên thấp (tải trước). */
export function loadList(source: ListSource, { force = false, background = false }: { force?: boolean; background?: boolean } = {}): Promise<void> {
  const s = slots[source];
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
        const msg = errorText(source, err);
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
  const s = slots[source];
  s.gen += 1;
  s.at = 0;
  s.controller?.abort();
  s.inflight = null;
  s.controller = null;
  s.loading = false;
  emit(source);
  if (listeners.size > 0) void loadList(source);
}

/** Bỏ mọi bản (đăng xuất, đổi tài khoản). */
export function clearWatchlistCache() {
  for (const source of ["watch", "vn30"] as const) {
    const s = slots[source];
    s.controller?.abort();
    s.gen += 1;   // lời gọi còn chạy của bản cũ không ghi được nữa
    slots[source] = { ...blank(), gen: s.gen };
    emit(source);
  }
  selected = null;
}

if (typeof window !== "undefined") {
  onWatchlistChanged(() => invalidateList("watch"));
  // Quay lại tab trình duyệt sau một lúc: làm mới bản đã cũ của các danh sách đang có người xem
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible" || listeners.size === 0) return;
    for (const source of ["watch", "vn30"] as const) if (slots[source].data !== null) void loadList(source);
  });
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

/** Trạng thái một danh sách; `enabled` thì tự tải (bản còn mới thì không gọi). Bản quá MAX_AGE_MS coi như chưa có. */
export function useListCache<S extends ListSource>(source: S, enabled: boolean): ListState<ListData[S]> & { retry: () => void } {
  const snap = useSyncExternalStore(subscribe, () => snapshots[source], () => EMPTY) as ListState<ListData[S]>;
  useEffect(() => {
    if (!enabled) return;
    const s = slots[source];
    if (s.data !== null && Date.now() - s.at > MAX_AGE_MS) {
      Object.assign(s, { data: null, at: 0, staleError: null });
      emit(source);
    }
    void loadList(source);
  }, [source, enabled]);
  const retry = useCallback(() => {
    const s = slots[source];
    s.error = null;
    s.staleError = null;
    void loadList(source, { force: true });
  }, [source]);
  return { ...snap, retry };
}

/** Tab đã chọn trong phiên của tab trình duyệt: đổi mã (trang dựng lại) giữ đúng tab người dùng đang xem. */
let selected: ListSource | null = null;

export function selectedSource(): ListSource | null {
  return selected;
}

export function rememberSource(source: ListSource) {
  selected = source;
}
