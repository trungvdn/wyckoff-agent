"use client";

import { useEffect, useRef, type ReactNode } from "react";

/** Giữ điều hướng bằng liên kết gốc và đóng menu sau khi chọn mục. */
export function MobileMenu({ children }: { children: ReactNode }) {
  const menu = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const close = (event: Event) => {
      if (menu.current?.open && !menu.current.contains(event.target as Node)) menu.current.open = false;
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("focusin", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("focusin", close);
    };
  }, []);
  return (
    <details ref={menu} className="group relative lg:hidden"
      onClick={e => {
        if (e.target instanceof Element && e.target.closest("a")) e.currentTarget.open = false;
      }}
      onKeyDown={e => {
        if (e.key === "Escape") {
          e.currentTarget.open = false;
          e.currentTarget.querySelector("summary")?.focus();
        }
      }}
    >
      {children}
    </details>
  );
}
