"use client";

import { useCallback, useSyncExternalStore } from "react";

/** Khớp media query hay không, đổi theo cửa sổ. Server và lần vẽ đầu luôn là false nên không lệch hydrate. */
export function useMedia(query: string): boolean {
  const subscribe = useCallback((cb: () => void) => {
    const m = window.matchMedia(query);
    m.addEventListener("change", cb);
    return () => m.removeEventListener("change", cb);
  }, [query]);
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches, () => false);
}
