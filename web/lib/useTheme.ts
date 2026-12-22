"use client";

// Bộ màu đang dùng (#73), cho các biểu đồ canvas đọc màu từ biến CSS.
import { useSyncExternalStore } from "react";
import type { Theme } from "@/lib/theme";

function subscribe(onChange: () => void): () => void {
  const obs = new MutationObserver(onChange);
  obs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => obs.disconnect();
}

const current = (): Theme => (document.documentElement.getAttribute("data-theme") === "light" ? "light" : "dark");

/**
 * Bộ màu đang dùng; đổi khi người dùng chọn giao diện khác, máy đổi Sáng / Tối hoặc lúc in. Biểu đồ canvas đọc màu
 * từ biến CSS một lần lúc dựng nên đưa giá trị này vào dependency của effect dựng biểu đồ (hoặc effect áp màu, như PriceChart).
 */
export function useTheme(): Theme {
  return useSyncExternalStore(subscribe, current, () => "dark");
}
