"use client";

// Hàng tab trong một thẻ của trang Hôm nay (Giải đấu / Khóa học). Nội dung từng tab do server dựng sẵn, tab chỉ đổi phần hiện.
import { useId, useState, type KeyboardEvent, type ReactNode } from "react";
import { cx } from "@/components/ui/Card";

export function TodayTabs({ label, tabs }: { label: string; tabs: { id: string; label: string; content: ReactNode }[] }) {
  const [active, setActive] = useState(tabs[0]?.id);
  const uid = useId();
  if (tabs.length === 1) return <>{tabs[0].content}</>;
  const onKey = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = tabs[(i + step + tabs.length) % tabs.length];
    setActive(next.id);
    document.getElementById(`${uid}-${next.id}-tab`)?.focus();
  };
  return (
    <div className="flex flex-1 flex-col gap-4">
      <div role="tablist" aria-label={label} className="flex gap-1 border-b border-line">
        {tabs.map((t, i) => {
          const on = t.id === active;
          return (
            <button
              key={t.id}
              id={`${uid}-${t.id}-tab`}
              type="button"
              role="tab"
              aria-selected={on}
              aria-controls={`${uid}-${t.id}-panel`}
              tabIndex={on ? 0 : -1}
              onClick={() => setActive(t.id)}
              onKeyDown={(e) => onKey(e, i)}
              className={cx(
                "-mb-px inline-flex h-10 cursor-pointer items-center border-b-2 px-4 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-pos",
                on ? "rounded-t-lg border-pos bg-pos/10 font-semibold text-fg" : "border-transparent font-medium text-muted hover:text-fg",
              )}
            >
              {t.label}
            </button>
          );
        })}
      </div>
      {tabs.map((t) => (
        <div key={t.id} id={`${uid}-${t.id}-panel`} role="tabpanel" aria-labelledby={`${uid}-${t.id}-tab`} hidden={t.id !== active} className="flex-1">
          {t.content}
        </div>
      ))}
    </div>
  );
}
