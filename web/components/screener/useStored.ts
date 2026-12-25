"use client";

import { useSyncExternalStore } from "react";

// Lựa chọn giao diện nhớ trên máy này (thu gọn phễu, bộ cột). Server và lần vẽ đầu dùng `fallback` nên không lệch hydrate.
const EVENT = "wyckoff:screener-stored";
const memory = new Map<string, string>(); // trình duyệt chặn localStorage: vẫn đổi được trong phiên này

function subscribe(cb: () => void) {
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}
function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return memory.get(key) ?? null;
  }
}

export function useStored<T extends string>(key: string, options: readonly T[], fallback: T): [T, (value: T) => void] {
  const raw = useSyncExternalStore(subscribe, () => read(key), () => null);
  const set = (value: T) => {
    try {
      localStorage.setItem(key, value);
    } catch {
      memory.set(key, value);
    }
    window.dispatchEvent(new Event(EVENT));
  };
  return [options.find((o) => o === raw) ?? fallback, set];
}
