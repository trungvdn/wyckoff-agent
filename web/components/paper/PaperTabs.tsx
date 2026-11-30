"use client";

// Năm tab của Đầu tư giả lập (#85): Bảng giá, Đặt lệnh, Sổ lệnh, Tài sản, Lịch sử. Từ 1280px cột trái cũng có mục con tương ứng.
// Kiểu gạch chân chung của mọi trang (components/ui/UnderlineTabs.tsx). Bấm tab chỉ đổi URL tại chỗ (onPaperTabClick),
// PaperTabShell giữ các tab cùng sống nên không dựng lại biểu đồ.
import { usePathname } from "next/navigation";
import type { MouseEvent } from "react";
import { UnderlineTabs } from "@/components/ui/UnderlineTabs";
import { PAPER_ASSETS_HREF, PAPER_BOARD_HREF, PAPER_HISTORY_HREF, PAPER_HREF, PAPER_ORDERS_HREF, paperHref } from "@/lib/market";
import { usePaperAccount } from "./PaperAccount";
import { PaperHeaderControls } from "./PaperHeader";
import { onPaperTabClick } from "./PaperTabShell";

export const PAPER_TABS = [
  { href: PAPER_BOARD_HREF, label: "Bảng giá" },
  { href: PAPER_HREF, label: "Đặt lệnh" },
  { href: PAPER_ORDERS_HREF, label: "Sổ lệnh" },
  { href: PAPER_ASSETS_HREF, label: "Tài sản" },
  { href: PAPER_HISTORY_HREF, label: "Lịch sử" },
];

export function PaperTabs() {
  const pathname = usePathname();
  const account = usePaperAccount();
  return (
    <UnderlineTabs
      label="Đầu tư giả lập"
      trailing={<PaperHeaderControls />}
      className="max-sm:gap-2"
      tabsClassName="gap-2 sm:gap-6"
      tabs={PAPER_TABS.map((t) => {
        const href = paperHref(t.href, account);
        return { key: t.href, label: t.label, href, active: pathname === t.href, onClick: (e) => onPaperTabClick(e as MouseEvent<HTMLAnchorElement>, href) };
      })}
    />
  );
}
