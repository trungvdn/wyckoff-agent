"use client";

// Phần của tab Danh mục ở hàng tiêu đề (PaperTabs): giờ số liệu cạnh tên tab, nút Ẩn số tiền và Thu gọn bên phải.
import { ChevronDown, ChevronUp, Eye, EyeOff } from "lucide-react";
import { fmtDate, fmtHourMinute } from "@/lib/format";
import { toggleCollapsed, toggleMasked, useCollapsed, useMasked, useShownAt } from "./chrome";

const BTN = "inline-flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-line bg-surface text-sm font-semibold text-fg transition-colors hover:border-muted hover:bg-raised focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pos";

export function PortfolioAsOf() {
  const at = useShownAt();
  return at && <span className="text-[13px] whitespace-nowrap text-muted tabular-nums max-sm:hidden">{at.length > 10 ? `${fmtHourMinute(at)} · ${fmtDate(at)}` : `Giá phiên ${fmtDate(at)}`}</span>;
}

export function PortfolioTools() {
  const at = useShownAt();
  const masked = useMasked(), collapsed = useCollapsed();
  if (!at) return null;
  return (
    <div className="flex items-center gap-2">
      <button type="button" aria-pressed={masked} aria-label="Ẩn số tiền ở trang Danh mục" title={masked ? "Hiện số tiền" : "Ẩn số tiền"} onClick={toggleMasked} className={`${BTN} w-10`}>
        {masked ? <EyeOff aria-hidden="true" className="size-4" /> : <Eye aria-hidden="true" className="size-4" />}
      </button>
      <button type="button" aria-expanded={!collapsed} aria-controls="danh-muc-tong-quan" onClick={toggleCollapsed} className={`${BTN} min-w-[112px] px-3`}>
        {collapsed ? <ChevronDown aria-hidden="true" className="size-4" /> : <ChevronUp aria-hidden="true" className="size-4" />}
        {collapsed ? "Tổng quan" : "Thu gọn"}
      </button>
    </div>
  );
}
