"use client";

// Nút, link dẫn tới trang Gói dịch vụ (#35). Chưa mở bán cho người dùng thường (`sales_open` false, docs/subscription.md#mở-bán)
// thì thay bằng chữ vàng "Sắp ra mắt"; admin luôn thấy nút thật để kiểm thử.
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { cx } from "@/components/ui/Card";
import { getSubscription } from "@/lib/api";
import { BILLING_HREF } from "@/lib/market";

let cached: Promise<boolean> | null = null;

function loadSalesOpen(): Promise<boolean> {
  if (!cached) {
    // Lỗi mạng: coi như chưa mở (không lộ nút mua), lần sau hỏi lại
    cached = getSubscription().then((s) => s.sales_open === true).catch(() => {
      cached = null;
      return false;
    });
  }
  return cached;
}

/** Đã mở bán cho người này chưa; null khi đang tải. */
export function useSalesOpen(): boolean | null {
  const [open, setOpen] = useState<boolean | null>(null);
  useEffect(() => {
    let alive = true;
    loadSalesOpen().then((v) => { if (alive) setOpen(v); });
    return () => { alive = false; };
  }, []);
  return open;
}

export function SoonLabel({ className }: { className?: string }) {
  return <span className={cx("font-semibold text-soon", className)}>Sắp ra mắt</span>;
}

/** `variant="button"`: nút xanh cao 44px (thẻ Cần gói dịch vụ); `"link"`: chữ đậm trong dòng. Đang tải thì giữ chỗ trống. */
export function UpgradeLink({ variant = "link", children = "Xem các gói", className }: { variant?: "button" | "link" | "cta"; children?: ReactNode; className?: string }) {
  const open = useSalesOpen();
  if (open === null) return variant === "link" ? null : <span aria-hidden="true" className="inline-block h-11" />;
  if (!open) return <SoonLabel className={variant === "button" ? "inline-flex h-11 items-center text-sm" : variant === "cta" ? "inline-flex min-h-11 items-center text-xs" : className} />;
  if (variant === "cta") {
    // Khối cần gói ở trang Hôm nay: link nhỏ có mũi tên
    return (
      <Link href={BILLING_HREF} className={cx("flex min-h-11 shrink-0 items-center gap-1 text-xs font-medium text-cta hover:text-cta-hover", className)}>
        {children}
        <ArrowRight aria-hidden="true" className="size-3.5" />
      </Link>
    );
  }
  return variant === "button" ? (
    <Link href={BILLING_HREF} className={cx("inline-flex h-11 items-center rounded-lg bg-pos px-[18px] text-sm font-semibold text-on-pos hover:bg-pos-hover", className)}>
      {children}
    </Link>
  ) : (
    <Link href={BILLING_HREF} className={cx("font-semibold text-pos hover:text-pos-hover", className)}>{children}</Link>
  );
}

/** Thông báo `view_limit` của API kết bằng câu mời mua gói ("Gói tháng hoặc Gói năm cho xem thêm mã."): chưa mở bán thì bỏ câu đó. */
export function ViewLimitText({ message }: { message: string }) {
  const open = useSalesOpen();
  return <>{open === true ? message : message.replace(/\s[^.]*cho xem thêm mã\.$/, "")}</>;
}
