"use client";

// Năm tab của Đầu tư giả lập (#85): Bảng giá, Đặt lệnh, Sổ lệnh, Tài sản, Lịch sử; chuyển tab bằng menu xổ Đầu tư giả lập
// trên thanh menu (navItems.ts, giữ `?tai-khoan=`), không còn hàng tab con riêng (05/12/2026).
// Bố cục kiểu Order Ticket của IBKR: Bảng giá không có phần đầu (bảng chiếm tối đa chỗ, nút Hướng dẫn ở thanh công cụ
// của bảng). Tab khác: dòng thông báo nhỏ, rồi tiêu đề lớn là tên tab kèm ô tài khoản, nút Đặt lại vốn (chỉ Đặt lệnh);
// bên phải là hàng số liệu tài khoản do tab Đặt lệnh gửi lên; riêng Đặt lệnh có hàng tab Biểu đồ / Sổ lệnh / Khớp lệnh / Thông tin.
import "./terminal.css";
import { Info, X } from "lucide-react";
import { usePathname } from "next/navigation";
import { useSyncExternalStore, type ReactNode } from "react";
import { cx } from "@/components/ui/Card";
import { PAPER_ASSETS_HREF, PAPER_BOARD_HREF, PAPER_HISTORY_HREF, PAPER_HREF, PAPER_ORDERS_HREF } from "@/lib/market";
import { PaperHeaderControls, PaperResetButton, usePaperMetricsSlotRef, usePaperTabsSlotRef, usePaperTrial } from "./PaperHeader";

// Thanh thông báo đã ẩn: nhớ trong localStorage; nếu trình duyệt chặn lưu trữ thì nhớ trong bộ nhớ tới khi tải lại trang
const noteListeners = new Set<() => void>();
const noteMemory = new Set<string>();
const subscribeNote = (cb: () => void) => { noteListeners.add(cb); return () => { noteListeners.delete(cb); }; };
function noteHidden(key: string): boolean {
  if (noteMemory.has(key)) return true;
  try { return localStorage.getItem(key) === "1"; } catch { return false; }
}
function hideNote(key: string) {
  noteMemory.add(key);
  try { localStorage.setItem(key, "1"); } catch { /* không lưu được: chỉ ẩn tới khi tải lại */ }
  noteListeners.forEach((f) => f());
}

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
  const noteKey = `paper-note-dismissed:${trial ? "trial" : "user"}`;
  const dismissed = useSyncExternalStore(subscribeNote, () => noteHidden(noteKey), () => false);
  const current = PAPER_TABS.find((t) => t.href === pathname) ?? PAPER_TABS[1];
  if (pathname === PAPER_BOARD_HREF) return null;
  const dismiss = () => hideNote(noteKey);
  return (
    <div className="flex min-w-0 flex-col gap-3">
      {/* Thanh thông báo nổi bật như "This is not a brokerage account" của IBKR: nền xanh ngọc nhạt hợp thanh điều hướng,
          vạch trái đậm, biểu tượng tròn, đóng được (nhớ trong localStorage, chơi thử và tài khoản thường nhớ riêng) */}
      {!dismissed && (
        <div role="note" className="flex min-w-0 items-center gap-2.5 rounded-md border border-line bg-sunken py-2 pr-1.5 pl-3 sm:pl-3.5">
          <Info aria-hidden="true" className="size-4 shrink-0 text-pos" strokeWidth={2} />
          <p className="m-0 min-w-0 flex-1 text-sm leading-snug text-muted">
            {trial
              ? <><strong className="font-semibold">Bạn đang chơi thử bằng tiền ảo.</strong> Lệnh khớp sau phiên theo dữ liệu thị trường, không gửi lên sàn. Đăng ký để giữ lại tài khoản.</>
              : <><strong className="font-semibold">Đây không phải tài khoản chứng khoán thật.</strong> Đây là tài khoản giả lập bằng tiền ảo: lệnh khớp theo dữ liệu thị trường, không gửi lên sàn.</>}
          </p>
          <button type="button" onClick={dismiss} aria-label="Ẩn thông báo" title="Ẩn thông báo"
            className="-my-0.5 grid size-6 shrink-0 cursor-pointer place-items-center rounded text-faint transition-colors hover:bg-raised hover:text-fg focus-visible:outline-2 focus-visible:outline-pos">
            <X aria-hidden="true" className="size-3.5" />
          </button>
        </div>
      )}
      {/* Hàng giữa dòng chú thích và tiêu đề: ô Tài khoản và nút Đặt lại vốn, căn phải, có đường kẻ dưới; trống thì ẩn */}
      {current.href !== PAPER_HREF && <div className="flex min-h-9 min-w-0 items-center justify-end gap-3 border-b border-line pb-1.5 empty:hidden">
        <PaperHeaderControls />
      </div>}
      {/* Tiêu đề là tên tab (như "Order Ticket"), sát bên là ô tài khoản và Đặt lại vốn; bên phải là hàng số liệu tài
          khoản (createPortal vào slot). Giữ sẵn chiều cao hàng số liệu ở tab Đặt lệnh để lúc tải không nhảy bố cục */}
      <div className="paper-balance flex min-w-0 flex-wrap items-center justify-between gap-x-8 gap-y-3">
        <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2">
          <p className="m-0 min-w-0 truncate text-2xl font-bold tracking-tight text-fg sm:text-[28px]">{current.label}</p>
          {current.href === PAPER_HREF && <>
            <span className="rounded border border-pos/30 bg-pos/10 px-2 py-1 text-xs font-semibold text-pos">Giả lập</span>
            <PaperHeaderControls />
          </>}
          <PaperResetButton />
        </div>
        <div ref={slotRef} className={cx("min-w-0 max-lg:w-full", current.href === PAPER_HREF && "min-h-[140px] lg:min-h-16")} />
      </div>
      {/* Trang Đặt lệnh: hàng tab Biểu đồ / Sổ lệnh / Khớp lệnh / Thông tin (PaperTradeCard gửi lên), giữ sẵn chiều cao 41px */}
      {current.href === PAPER_HREF && <div ref={tabsRef} className="min-h-[41px]" />}
    </div>
  );
}

/** Khung cả trang Đầu tư giả lập: Bảng giá tràn hết bề ngang; Đặt lệnh tràn ngang, tab khác gọn trong 1320px, căn giữa, để màn rộng không
 *  dàn trải (như Client Portal IBKR). Luôn cùng một thẻ div nên đổi tab không dựng lại các tab đang sống. */
export function PaperFrame({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const board = pathname === PAPER_BOARD_HREF;
  const width = pathname === PAPER_HREF ? "paper-terminal" : "mx-auto max-w-[1320px]";
  return <div className={cx("flex w-full min-w-0 flex-col gap-4", !board && width)}>{children}</div>;
}
