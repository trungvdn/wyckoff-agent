"use client";

// Gợi ý cuộn ngang cho hàng chip / pill cuộn được (21/12/2026, trang Phương pháp Wyckoff: hàng lọc Watchlist, Nhật ký sự
// kiện): mép còn nội dung khuất thì hiện dải mờ cùng màu nền kèm nút mũi tên; bấm thì cuộn khoảng 70% bề rộng khung.
// Đặt trong khung `relative` bọc phần tử cuộn; trạng thái mép đọc từ `useScrollEdges`.
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { RefObject } from "react";
import { cx } from "@/components/ui/Card";

const FADE: Record<"surface" | "sunken", { l: string; r: string }> = {
  surface: { l: "from-surface via-surface/90", r: "from-surface via-surface/90" },
  sunken: { l: "from-sunken via-sunken/90", r: "from-sunken via-sunken/90" },
};

export function ScrollEdges({ target, edges, bg = "surface", label }: {
  target: RefObject<HTMLElement | null>;
  edges: { l: boolean; r: boolean };
  /** Màu nền dưới hàng cuộn, để dải mờ hòa vào nền */
  bg?: "surface" | "sunken";
  /** Tên hàng cuộn cho aria-label của nút, ví dụ "bộ lọc" */
  label: string;
}) {
  const move = (dir: -1 | 1) => {
    const el = target.current;
    if (el) el.scrollBy({ left: dir * Math.max(80, el.clientWidth * 0.7), behavior: "smooth" });
  };
  const side = (dir: -1 | 1) => {
    const shown = dir < 0 ? edges.l : edges.r;
    const Icon = dir < 0 ? ChevronLeft : ChevronRight;
    return (
      <button
        type="button"
        tabIndex={-1}
        aria-hidden={!shown}
        aria-label={`Cuộn ${label} sang ${dir < 0 ? "trái" : "phải"}`}
        onClick={() => move(dir)}
        className={cx(
          "absolute inset-y-0 z-10 flex w-8 cursor-pointer items-center text-muted transition-opacity duration-150 hover:text-fg",
          dir < 0 ? `left-0 justify-start bg-gradient-to-r pl-0.5 ${FADE[bg].l} to-transparent` : `right-0 justify-end bg-gradient-to-l pr-0.5 ${FADE[bg].r} to-transparent`,
          shown ? "opacity-100" : "pointer-events-none opacity-0",
        )}
      >
        <Icon aria-hidden="true" className="size-4" strokeWidth={2.25} />
      </button>
    );
  };
  return (
    <>
      {side(-1)}
      {side(1)}
    </>
  );
}
