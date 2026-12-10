"use client";

// Thanh điều hướng của Sảnh Gieo Hạt (#103): công tắc 4 tab, nền sáng của tab đang chọn trượt theo bằng `layoutId` của
// framer-motion. Badge số trên tab (ví dụ quà nhiệm vụ chưa nhận ở Sảnh chơi) nảy vào khi xuất hiện. Đúng mẫu tablist:
// `role="tab"`, `aria-selected`, `aria-controls`; mũi tên trái phải, Home, End chuyển tab. Hàng cuộn ngang ở màn hẹp.
import { AnimatePresence, motion } from "framer-motion";
import type { LucideIcon } from "lucide-react";
import { useRef, type KeyboardEvent } from "react";
import { cx } from "@/components/ui/Card";
import { fmtInt } from "@/lib/format";

/** `badgeTone`: "gift" (vàng, quà chưa nhận) hoặc "count" (xanh sương, số món đang có); `badgeLabel` cho trình đọc màn hình. */
export type SubNavTab<K extends string> = { key: K; label: string; icon: LucideIcon; badge?: number; badgeTone?: "gift" | "count"; badgeLabel?: string };

export function GameSubNav<K extends string>({ tabs, active, onChange, idPrefix, label }: {
  tabs: SubNavTab<K>[];
  active: K;
  onChange: (key: K) => void;
  /** Tiền tố `id` của tab và panel: tab `${idPrefix}-tab-${key}`, panel `${idPrefix}-panel-${key}` */
  idPrefix: string;
  label: string;
}) {
  const list = useRef<HTMLDivElement>(null);

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const i = tabs.findIndex((t) => t.key === active);
    const next = e.key === "ArrowRight" ? i + 1 : e.key === "ArrowLeft" ? i - 1 : e.key === "Home" ? 0 : e.key === "End" ? tabs.length - 1 : null;
    if (next == null) return;
    e.preventDefault();
    const t = tabs[(next + tabs.length) % tabs.length];
    onChange(t.key);
    list.current?.querySelector<HTMLElement>(`#${idPrefix}-tab-${t.key}`)?.focus();
  };

  return (
    <div ref={list} role="tablist" aria-label={label} onKeyDown={onKey}
      className="game-card flex w-full gap-1 overflow-x-auto rounded-2xl p-1.5 [scrollbar-width:none] sm:w-fit">
      {tabs.map((t) => {
        const on = t.key === active;
        const Icon = t.icon;
        return (
          <button key={t.key} type="button" role="tab" id={`${idPrefix}-tab-${t.key}`} aria-controls={`${idPrefix}-panel-${t.key}`}
            aria-selected={on} tabIndex={on ? 0 : -1} onClick={() => onChange(t.key)}
            className={cx("relative inline-flex h-11 shrink-0 cursor-pointer items-center gap-2 rounded-xl px-4 text-sm font-semibold whitespace-nowrap transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pos",
              on ? "text-fg" : "text-muted hover:text-fg")}>
            {on && (
              // Nền tab đang chọn: một phần tử dùng chung layoutId nên trượt từ tab cũ sang tab mới
              <motion.span layoutId={`${idPrefix}-pill`} aria-hidden transition={{ type: "spring", stiffness: 520, damping: 38 }}
                className="absolute inset-0 rounded-xl border border-pos/40 bg-linear-to-b from-pos/20 to-pos/5 shadow-[inset_0_1px_0_var(--color-game-rim-hi),0_6px_18px_-8px_var(--color-pos)]" />
            )}
            <Icon className={cx("relative size-4", on && "text-pos")} aria-hidden />
            <span className="relative">{t.label}</span>
            <AnimatePresence>
              {t.badge ? (
                <motion.span key="badge" initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }}
                  transition={{ type: "spring", stiffness: 600, damping: 18 }}
                  aria-label={t.badgeLabel ?? `${fmtInt(t.badge)} quà chưa nhận`}
                  className={cx("relative grid h-5 min-w-5 place-items-center rounded-full px-1.5 font-mono text-[11px] font-black tabular-nums",
                    t.badgeTone === "count" ? "bg-dew-soft text-dew ring-1 ring-dew/50" : "bg-medal-gold text-bg shadow-[0_0_10px_var(--color-medal-gold)]")}>
                  {fmtInt(t.badge)}
                </motion.span>
              ) : null}
            </AnimatePresence>
          </button>
        );
      })}
    </div>
  );
}
