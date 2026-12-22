// Mã đang được mở ở trang Phương pháp Wyckoff (đổi mã, đổi khung). Điều hướng của App Router chạy trong transition nên
// URL chỉ đổi khi phân tích mới đã về; trong lúc chờ, khung Workspace cần biết mã đích để tô dòng Watchlist ngay và
// làm mờ dữ liệu cũ. Link bấm trong trang được bắt ở WorkspaceLayout, ô tìm mã ở Header gọi `beginWorkspaceNav`.
import { useSyncExternalStore } from "react";
import { normalizeSymbol, parseTimeframe } from "./market";

let target: string | null = null;
const listeners = new Set<() => void>();

function emit() {
  for (const l of listeners) l();
}

/** Khóa `<MÃ>-<khung>` của đường dẫn trang Phương pháp Wyckoff, null nếu là trang khác.
 *  `/co-phieu/hpg?tf=1W` -> `HPG-1W`; `/co-phieu/HPG/co-ban` -> null. */
export function workspaceKeyOf(href: string): string | null {
  const url = new URL(href, "http://x");
  const m = /^\/co-phieu\/([^/]+)\/?$/.exec(url.pathname);
  if (!m) return null;
  return `${normalizeSymbol(decodeURIComponent(m[1]))}-${parseTimeframe(url.searchParams.get("tf") ?? undefined)}`;
}

/** Bắt đầu mở một mã (gọi trước `router.push`); đường dẫn không phải trang Wyckoff thì bỏ qua. */
export function beginWorkspaceNav(href: string) {
  const key = workspaceKeyOf(href);
  if (!key || key === target) return;
  target = key;
  emit();
}

/** Điều hướng đã xong (URL đổi) hoặc bị bỏ. */
export function endWorkspaceNav() {
  if (target === null) return;
  target = null;
  emit();
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

export function useWorkspaceNavTarget(): string | null {
  return useSyncExternalStore(subscribe, () => target, () => null);
}
