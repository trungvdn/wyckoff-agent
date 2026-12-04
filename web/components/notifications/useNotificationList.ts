"use client";

// Danh sách tin của trang /thong-bao theo bộ lọc (nhóm, tìm, đã đọc, sắp xếp): trang đầu, tải thêm theo con trỏ, tải
// lại khi có tin mới. Lọc, tìm làm ở server (`/api/notifications`), nên hàng nghìn tin vẫn chỉ tải từng trang 30 tin.
import { useCallback, useEffect, useRef, useState } from "react";
import { getNotifications, type NotificationQuery } from "@/lib/api";
import type { NotificationItem } from "@/lib/types";

export interface NotificationList {
  items: NotificationItem[] | null;
  total: number | null;
  hasMore: boolean;
  /** Đang chờ kết quả của bộ lọc mới (gõ tìm kiếm): danh sách đang hiện là của bộ lọc cũ */
  stale: boolean;
  loadingMore: boolean;
  error: string | null;
  loadMore: () => void;
  retry: () => void;
  /** Tải lại trang đầu, giữ danh sách đang hiện tới khi trang mới về */
  reload: () => void;
  /** Cập nhật tại chỗ sau khi đọc một tin, đọc hết (không tải lại để dòng không nhảy khỏi danh sách) */
  patch: (fn: (x: NotificationItem) => NotificationItem) => void;
}

const message = (e: unknown) => (e instanceof Error && e.message ? e.message : "Không tải được thông báo.");

/** `refreshKey` đổi (có tin mới) thì tải lại trang đầu; `null` là chưa biết (chờ tóm tắt của chuông, tối đa 2 giây). */
export function useNotificationList(query: Omit<NotificationQuery, "cursor">, refreshKey: string | null): NotificationList {
  const [items, setItems] = useState<NotificationItem[] | null>(null);
  const [total, setTotal] = useState<number | null>(null);
  const [next, setNext] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const { category, q, status, sort } = query;
  const filterKey = JSON.stringify([category ?? null, q ?? "", status ?? "all", sort ?? "new"]);
  // Đổi nhóm, trạng thái, sắp xếp thì về trạng thái đang tải (khung giữ chỗ). Gõ tìm kiếm hay có tin mới thì giữ danh
  // sách cũ (làm mờ) tới khi kết quả về, không nháy khung giữ chỗ mỗi phím
  const resetKey = JSON.stringify([category ?? null, status ?? "all", sort ?? "new"]);
  const [shownKey, setShownKey] = useState(resetKey);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  if (shownKey !== resetKey) {
    setShownKey(resetKey);
    setItems(null);
    setTotal(null);
    setError(null);
  }
  const current = useRef(filterKey);
  useEffect(() => {
    current.current = filterKey;
  }, [filterKey]);

  useEffect(() => {
    const ctrl = new AbortController();
    const run = () => getNotifications({ category, q, status, sort }, ctrl.signal)
      .then((p) => {
        setItems(p.items);
        setTotal(p.total);
        setNext(p.next);
        setError(null);
        setLoadedKey(filterKey);
      })
      .catch((e: unknown) => {
        if (e instanceof Error && e.name === "AbortError") return;
        setError(message(e));
        setLoadedKey(filterKey);
      });
    // Gõ tìm kiếm: chờ người dùng ngừng gõ 300 ms; lần đầu chưa có tóm tắt: chờ tối đa 2 giây để không tải hai lần
    const wait = refreshKey == null ? 2000 : q ? 300 : 0;
    const t = setTimeout(run, wait);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [category, q, status, sort, filterKey, refreshKey, attempt]);

  const loadMore = useCallback(() => {
    if (next == null || loadingMore) return;
    const key = current.current;
    setLoadingMore(true);
    getNotifications({ category, q, status, sort, cursor: next })
      .then((p) => {
        if (current.current !== key) return;      // bộ lọc đã đổi trong lúc tải
        setItems((xs) => {
          const seen = new Set((xs ?? []).map((x) => x.id));
          return [...(xs ?? []), ...p.items.filter((x) => !seen.has(x.id))];
        });
        setTotal(p.total);
        setNext(p.next);
      })
      .catch((e: unknown) => setError(message(e)))
      .finally(() => setLoadingMore(false));
  }, [category, q, status, sort, next, loadingMore]);

  const retry = useCallback(() => {
    setError(null);
    if (items == null) setAttempt((n) => n + 1);
    else loadMore();
  }, [items, loadMore]);

  const reload = useCallback(() => setAttempt((n) => n + 1), []);

  const patch = useCallback((fn: (x: NotificationItem) => NotificationItem) => {
    setItems((xs) => xs?.map(fn) ?? xs);
  }, []);

  return { items, total, hasMore: next != null, stale: items != null && loadedKey !== filterKey, loadingMore, error,
    loadMore, retry, reload, patch };
}
