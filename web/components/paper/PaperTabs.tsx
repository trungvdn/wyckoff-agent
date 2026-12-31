"use client";

// Sáu tab của Đầu tư giả lập (#85): Bảng giá, Đặt lệnh, Danh mục, Sổ lệnh, Tài sản, Lịch sử; chuyển tab bằng menu xổ Đầu tư giả lập
// trên thanh menu (navItems.ts, giữ `?tai-khoan=`), không còn hàng tab con riêng (05/12/2026).
// Bố cục kiểu Order Ticket của IBKR: Bảng giá không có phần đầu (bảng chiếm tối đa chỗ, nút Hướng dẫn ở thanh công cụ
// của bảng), Đặt lệnh là bàn giao dịch kín màn hình nên cũng không có. Tab khác: dòng thông báo nhỏ, rồi tên tab và ô tài khoản cùng hàng.
import { Info, X } from "lucide-react";
import { usePathname } from "next/navigation";
import { useSyncExternalStore, type ReactNode } from "react";
import { cx } from "@/components/ui/Card";
import { PAPER_ASSETS_HREF, PAPER_BOARD_HREF, PAPER_HISTORY_HREF, PAPER_HREF, PAPER_ORDERS_HREF, PAPER_PORTFOLIO_HREF } from "@/lib/market";
import { PaperHeaderControls, usePaperTrial } from "./PaperHeader";
import { PortfolioAsOf, PortfolioTools } from "./portfolio/HeaderTools";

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
  { href: PAPER_PORTFOLIO_HREF, label: "Danh mục" },
  { href: PAPER_ORDERS_HREF, label: "Sổ lệnh" },
  { href: PAPER_ASSETS_HREF, label: "Tài sản" },
  { href: PAPER_HISTORY_HREF, label: "Lịch sử" },
];

export function PaperTabs() {
  const pathname = usePathname();
  const trial = usePaperTrial();
  const noteKey = `paper-note-dismissed:${trial ? "trial" : "user"}`;
  const dismissed = useSyncExternalStore(subscribeNote, () => noteHidden(noteKey), () => false);
  const current = PAPER_TABS.find((t) => t.href === pathname) ?? PAPER_TABS[1];
  if (pathname === PAPER_BOARD_HREF || pathname === PAPER_HREF) return null;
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
      {/* Tên tab bên trái, ô Tài khoản bên phải cùng hàng; chiều cao cố định nên ô tài khoản tải xong không đẩy trang.
          Màn hẹp thì nhãn trạng thái giải xuống dòng dưới, ô tài khoản vẫn cùng hàng tên tab */}
      <div className="flex min-h-9 min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-2 sm:min-h-[42px]">
        <div className="flex min-w-0 items-center gap-5">
          <p className="m-0 min-w-0 truncate text-2xl font-bold tracking-tight text-fg sm:text-[28px]">{current.label}</p>
          {pathname === PAPER_PORTFOLIO_HREF && <PortfolioAsOf />}
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2 max-sm:contents">
          {pathname === PAPER_PORTFOLIO_HREF && <PortfolioTools />}
          <PaperHeaderControls />
        </div>
      </div>
    </div>
  );
}

/** Khung cả trang Đầu tư giả lập: Bảng giá và Đặt lệnh tràn hết bề ngang, tab khác gọn trong 1320px, căn giữa, để màn rộng không
 *  dàn trải (như Client Portal IBKR). Luôn cùng một thẻ div nên đổi tab không dựng lại các tab đang sống. */
export function PaperFrame({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const full = pathname === PAPER_BOARD_HREF || pathname === PAPER_HREF;
  return <div data-touch-fields="" className={cx("flex w-full min-w-0 flex-col gap-4", !full && "mx-auto max-w-[1320px]")}>{children}</div>;
}
