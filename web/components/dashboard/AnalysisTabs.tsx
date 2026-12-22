"use client";

// Thanh tab dưới biểu đồ: Báo cáo Wyckoff, Kịch bản, Dòng thời gian sự kiện, Hỏi Agent. Tab đồng bộ với hash
// (#bao-cao, #kich-ban, #su-kien, #cung-cau, #da-khung, #ai) để link "Event Explorer" ở cột phải mở đúng tab; các tab giữ nguyên trong
// DOM (ẩn bằng `hidden`) nên cuộc hỏi Agent và trạng thái mở, gập không mất khi đổi tab.
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { cx } from "@/components/ui/Card";

export interface TabDef {
  id: string;
  label: string;
  badge?: ReactNode;
  panel: ReactNode;
  /** Chỉ dựng panel khi mở tab lần đầu (tab gọi thêm API), sau đó giữ trong DOM như các tab khác */
  lazy?: boolean;
}

export function AnalysisTabs({ tabs }: { tabs: TabDef[] }) {
  const [active, setActive] = useState(tabs[0]?.id);
  const [visited, setVisited] = useState<string[]>([]);
  if (active && !visited.includes(active)) setVisited([...visited, active]); // ghi nhận tab đã mở ngay trong lần render
  const listRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  // Theo danh sách id (mảng `tabs` mới mỗi lần vẽ): đổi mã không đọc lại hash rồi cuộn tới tab
  const ids = tabs.map((t) => t.id).join(",");
  useEffect(() => {
    const list = ids.split(",");
    function sync() {
      const id = window.location.hash.slice(1);
      if (list.includes(id)) {
        setActive(id);
        rootRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, [ids]);

  function select(id: string) {
    setActive(id);
    history.replaceState(null, "", `#${id}`);
  }

  function onKey(e: KeyboardEvent) {
    const i = tabs.findIndex((t) => t.id === active);
    const next = e.key === "ArrowRight" ? i + 1 : e.key === "ArrowLeft" ? i - 1 : e.key === "Home" ? 0 : e.key === "End" ? tabs.length - 1 : null;
    if (next == null) return;
    e.preventDefault();
    const t = tabs[(next + tabs.length) % tabs.length];
    select(t.id);
    listRef.current?.querySelector<HTMLButtonElement>(`#tab-${t.id}`)?.focus();
  }

  return (
    <div ref={rootRef} className="flex min-w-0 scroll-mt-20 flex-col gap-4">
      <div ref={listRef} role="tablist" aria-label="Phân tích chi tiết" onKeyDown={onKey} className="flex gap-1 overflow-x-auto border-b border-line [scrollbar-width:none]">
        {tabs.map((t) => {
          const on = t.id === active;
          return (
            <button
              key={t.id}
              id={`tab-${t.id}`}
              type="button"
              role="tab"
              aria-selected={on}
              aria-controls={`panel-${t.id}`}
              tabIndex={on ? 0 : -1}
              onClick={() => select(t.id)}
              className={cx(
                "-mb-px inline-flex h-11 flex-none cursor-pointer items-center gap-2 border-b-2 px-3.5 text-sm font-medium whitespace-nowrap transition-colors",
                on ? "border-pos text-fg" : "border-transparent text-muted hover:text-fg",
              )}
            >
              {t.label}
              {t.badge}
            </button>
          );
        })}
      </div>
      {tabs.map((t) => (
        <div key={t.id} id={`panel-${t.id}`} role="tabpanel" aria-labelledby={`tab-${t.id}`} hidden={t.id !== active} className="min-w-0">
          {!t.lazy || visited.includes(t.id) ? t.panel : null}
        </div>
      ))}
    </div>
  );
}
