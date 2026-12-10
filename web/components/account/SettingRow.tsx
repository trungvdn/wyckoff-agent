import type { ReactNode } from "react";
import { cx } from "@/components/ui/Card";

/** Cột nút hành động bên phải của mọi dòng ở trang Bảo mật: cùng bề rộng nên các nút (Bật xác thực hai lớp, Đổi mật khẩu,
 *  Hủy liên kết, Đăng xuất thiết bị khác...) thẳng hàng dọc từ trên xuống. Nút trong cột dùng `w-full`. */
export const ACTION_BUTTON = "w-full justify-center";

/** Một dòng cài đặt: tên và mô tả bên trái, cột nút cố định 220px bên phải (màn hẹp xuống dưới, nút giãn hết dòng). */
export function SettingRow({ title, note, actions, divided = true, children }: {
  title: ReactNode;
  note?: ReactNode;
  actions?: ReactNode;
  /** Kẻ ngăn phía trên (dòng đầu thẻ thì tắt) */
  divided?: boolean;
  /** Phần mở rộng dưới dòng: form đổi mật khẩu, các bước bật hai lớp, thông báo */
  children?: ReactNode;
}) {
  return (
    <div className={cx("flex flex-col gap-3 text-sm", divided && "border-t border-line pt-4")}>
      <div className="grid items-start gap-3 sm:grid-cols-[minmax(0,1fr)_220px] sm:gap-6">
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="font-medium text-fg">{title}</span>
          {note && <span className="text-xs break-words text-muted">{note}</span>}
        </div>
        {actions && <div className="flex flex-col gap-2">{actions}</div>}
      </div>
      {children}
    </div>
  );
}
