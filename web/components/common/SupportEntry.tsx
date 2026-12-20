"use client";

// Điểm mở "Paper2Pro Lắng Nghe" gắn trong hàng tiện ích của trang phân tích mật độ cao (Vĩ mô Thế giới, #83 vòng 4) thay cho
// nút nổi góc dưới phải: nút nổi đè lên trục giá biểu đồ, phân vị bản đồ nhiệt, nút theo dõi lịch. Có phần tử này trên
// trang thì nút nổi ẩn (`data-support-docked`, globals.css); bấm mở đúng hộp góp ý của SupportWidget. Người dùng đã ẩn nút
// ở Cài đặt thì điểm mở cũng ẩn (`.support-entry`). Trang khác không gắn nên giữ nút nổi.
import { MessageCircleQuestion } from "lucide-react";
import { cx } from "@/components/ui/Card";
import { openSupport } from "@/lib/support";

export function SupportEntry({ className }: { className?: string }) {
  return (
    <button type="button" data-support-docked onClick={openSupport} aria-label="Góp ý & Hỏi đáp" title="Góp ý & Hỏi đáp"
      className={cx("support-entry inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-line-strong px-2.5 text-[13px] text-fg-2 transition-colors duration-150 hover:bg-raised hover:text-fg focus-visible:outline-2 focus-visible:outline-macro", className)}>
      <MessageCircleQuestion aria-hidden="true" className="size-4" />
      <span className="max-md:hidden">Góp ý</span>
    </button>
  );
}
