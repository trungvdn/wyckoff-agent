"use client";

// Bộ lọc thu gọn trên điện thoại của Vĩ mô Thế giới (#83 vòng 4): Bản đồ nhiệt, Tác động Việt Nam, Lịch kinh tế dồn bộ lọc
// ít dùng (nhóm, cách xếp, kênh, ngành, quốc gia, mức tác động...) vào một ngăn mở từ đáy để bảng dữ liệu lên sớm. Chỉ lo
// phần hiển thị: nội dung bộ lọc và state vẫn thuộc từng tab (cùng state với hàng bộ lọc của màn rộng, nên đóng mở ngăn
// hay đổi cỡ màn hình không mất lựa chọn). Ngăn dùng Drawer (`sheet`): khóa cuộn nền, giữ Tab trong ngăn, Esc đóng, trả
// focus về nút Bộ lọc. Màn từ md trở lên không dùng: bộ lọc nằm sẵn trên hàng như cũ.
import { SlidersHorizontal, RotateCcw } from "lucide-react";
import type { ReactNode } from "react";
import { cx } from "@/components/ui/Card";
import { Drawer } from "./Drawer";

/** Nút mở ngăn bộ lọc (chỉ hiện dưới md), kèm số bộ lọc đang áp dụng. */
export function FilterTrigger({ count, onOpen, className }: { count: number; onOpen: () => void; className?: string }) {
  return (
    <button type="button" onClick={onOpen} aria-haspopup="dialog"
      aria-label={count ? `Bộ lọc, ${count} đang áp dụng` : "Bộ lọc"}
      className={cx("inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-md border px-3 text-[13px] font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-macro md:hidden",
        count ? "border-macro/60 bg-macro/10 text-fg" : "border-line text-fg-2 hover:border-line-strong hover:text-fg", className)}>
      <SlidersHorizontal aria-hidden="true" className="size-4" />Bộ lọc
      {count > 0 && <span className="grid min-w-5 place-items-center rounded-full bg-macro px-1 font-mono text-[11px] font-semibold text-bg tabular-nums">{count}</span>}
    </button>
  );
}

/** Ngăn bộ lọc: nội dung do tab truyền vào; chân ngăn có Đặt lại (khi đang lọc) và Xem kết quả. */
export function FilterSheet({ open, title = "Bộ lọc", onClose, onReset, count, result, children }: {
  open: boolean; title?: string; onClose: () => void; onReset: (() => void) | null; count: number;
  /** câu ngắn số kết quả ("12 chỉ số"), hiện trên nút đóng */
  result: string; children: ReactNode;
}) {
  const btn = "inline-flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-md px-4 text-sm font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-macro";
  return (
    <Drawer open={open} sheet title={title} onClose={onClose}
      subtitle={count ? `${count} bộ lọc đang áp dụng` : "Chưa áp dụng bộ lọc"}
      footer={(
        <div className="flex w-full items-center gap-2">
          <button type="button" onClick={() => onReset?.()} disabled={!onReset}
            className={cx(btn, "text-fg-2 hover:text-fg disabled:cursor-default disabled:opacity-40")}>
            <RotateCcw aria-hidden="true" className="size-4" />Đặt lại
          </button>
          <button type="button" onClick={onClose} className={cx(btn, "ml-auto bg-raised text-fg ring-1 ring-line-strong hover:bg-raised/70")}>
            Xem {result}
          </button>
        </div>
      )}>
      <div className="flex flex-col gap-4">{children}</div>
    </Drawer>
  );
}

/** Nhóm trong ngăn bộ lọc: nhãn nhỏ và các lựa chọn. */
export function FilterGroup({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={label} className="flex flex-col gap-1.5">
      <span className="text-xs font-semibold text-muted">{label}</span>
      <div className="flex flex-wrap items-center gap-1.5">{children}</div>
    </div>
  );
}
