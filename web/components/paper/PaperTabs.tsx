"use client";

// Năm tab của Đầu tư giả lập (#85): Bảng giá, Đặt lệnh, Sổ lệnh, Tài sản, Lịch sử; chuyển tab bằng menu xổ Đầu tư giả lập
// trên thanh menu (navItems.ts, giữ `?tai-khoan=`), không còn hàng tab con riêng (05/12/2026).
// Bố cục kiểu Order Ticket của IBKR: Bảng giá không có phần đầu (bảng chiếm tối đa chỗ, nút Hướng dẫn ở thanh công cụ
// của bảng). Tab khác: dòng thông báo nhỏ, rồi tiêu đề lớn là tên tab kèm ô tài khoản, nút Đặt lại vốn (chỉ Đặt lệnh);
// bên phải là hàng số liệu tài khoản do tab Đặt lệnh gửi lên; riêng Đặt lệnh có hàng tab Biểu đồ / Sổ lệnh / Khớp lệnh / Thông tin.
import { Info } from "lucide-react";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { cx } from "@/components/ui/Card";
import { PAPER_ASSETS_HREF, PAPER_BOARD_HREF, PAPER_HISTORY_HREF, PAPER_HREF, PAPER_ORDERS_HREF } from "@/lib/market";
import { PaperHeaderControls, usePaperMetricsSlotRef, usePaperTabsSlotRef, usePaperTrial } from "./PaperHeader";

export const PAPER_TABS = [
  { href: PAPER_BOARD_HREF, label: "Bảng giá" },
  { href: PAPER_HREF, label: "Đặt lệnh" },
  { href: PAPER_ORDERS_HREF, label: "Sổ lệnh" },
  { href: PAPER_ASSETS_HREF, label: "Tài sản" },
  { href: PAPER_HISTORY_HREF, label: "Lịch sử" },
];

export function PaperTabs() {
  const pathname = usePathname();
  const trial = usePaperTrial();
  const slotRef = usePaperMetricsSlotRef();
  const tabsRef = usePaperTabsSlotRef();
  const current = PAPER_TABS.find((t) => t.href === pathname) ?? PAPER_TABS[1];
  if (pathname === PAPER_BOARD_HREF) return null;
  return (
    <div className="flex min-w-0 flex-col gap-3">
      {/* Dòng thông báo nhỏ như "This is not a brokerage account" của IBKR */}
      <p role="note" className="m-0 flex items-start gap-2 rounded-md border border-line bg-sunken px-3 py-2 text-xs leading-relaxed text-muted">
        <Info aria-hidden="true" className="mt-px size-3.5 shrink-0 text-pos" />
        {trial
          ? "Bạn đang chơi thử bằng tiền ảo: lệnh khớp sau phiên theo dữ liệu thị trường, không gửi lên sàn. Đăng ký để giữ lại tài khoản."
          : "Đây là tài khoản giả lập bằng tiền ảo, không phải tài khoản chứng khoán thật: lệnh khớp theo dữ liệu thị trường, không gửi lên sàn."}
      </p>
      {/* Tiêu đề là tên tab (như "Order Ticket"), sát bên là ô tài khoản và Đặt lại vốn; bên phải là hàng số liệu tài
          khoản (createPortal vào slot). Giữ sẵn chiều cao hàng số liệu ở tab Đặt lệnh để lúc tải không nhảy bố cục */}
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-8 gap-y-3">
        <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2">
          <p className="m-0 min-w-0 truncate text-2xl font-bold tracking-tight text-fg sm:text-[28px]">{current.label}</p>
          <PaperHeaderControls />
        </div>
        <div ref={slotRef} className={cx("min-w-0 max-lg:w-full", current.href === PAPER_HREF && "min-h-[140px] lg:min-h-16")} />
      </div>
      {/* Trang Đặt lệnh: hàng tab Biểu đồ / Sổ lệnh / Khớp lệnh / Thông tin (PaperTradeCard gửi lên), giữ sẵn chiều cao 41px */}
      {current.href === PAPER_HREF && <div ref={tabsRef} className="min-h-[41px]" />}
    </div>
  );
}

/** Khung cả trang Đầu tư giả lập: Bảng giá tràn hết bề ngang; Đặt lệnh trong 1600px (có cột Danh mục), tab khác gọn trong 1320px, căn giữa, để màn rộng không
 *  dàn trải (như Client Portal IBKR). Luôn cùng một thẻ div nên đổi tab không dựng lại các tab đang sống. */
export function PaperFrame({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const board = pathname === PAPER_BOARD_HREF;
  // Đặt lệnh có thêm cột Danh mục bên trái nên rộng tới 1600px
  const width = pathname === PAPER_HREF ? "mx-auto max-w-[1600px]" : "mx-auto max-w-[1320px]";
  return <div className={cx("flex w-full min-w-0 flex-col gap-4", !board && width)}>{children}</div>;
}
