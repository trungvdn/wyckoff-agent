"use client";

// Năm tab của Đầu tư giả lập (#85): Bảng giá, Đặt lệnh, Sổ lệnh, Tài sản, Lịch sử. Từ 1280px cột trái cũng có mục con tương ứng.
// Thanh điều hướng gọn riêng cho khu Trading (không dùng UnderlineTabs chung của các trang khác):
// - Từ 640px: nhóm nút liền (segmented) căn trái, tab đang chọn nền xanh ngọc nhạt; không kẻ ngang hết chiều rộng. Thiếu
//   chỗ (máy tính bảng, khi có ô chọn tài khoản giải) thì cuộn ngang trong nhóm, không xuống dòng, tab đang chọn tự cuộn vào.
// - Dưới 640px: nút chọn khu vực mở danh sách đủ 5 tab, đánh dấu tab đang chọn.
// - Bên phải: ô tài khoản, Đặt lại vốn, Hướng dẫn (PaperHeaderControls).
// Bấm tab chỉ đổi URL tại chỗ (onPaperTabClick), PaperTabShell giữ các tab cùng sống nên không dựng lại biểu đồ.
import { Check, ChevronDown } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type MouseEvent } from "react";
import { cx } from "@/components/ui/Card";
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

const SEG = "relative inline-flex h-7 shrink-0 items-center rounded-md px-3 text-[13px] leading-none whitespace-nowrap transition-colors duration-150 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-pos";
const SEG_ON = "bg-pos-soft font-semibold text-pos shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--color-pos)_35%,transparent)]";
const SEG_OFF = "font-medium text-muted hover:bg-raised hover:text-fg";

export function PaperTabs() {
  const pathname = usePathname();
  const account = usePaperAccount();
  const tabs = PAPER_TABS.map((t) => ({ ...t, link: paperHref(t.href, account), active: pathname === t.href }));
  const current = tabs.find((t) => t.active) ?? tabs[0];
  // Nhóm tab cuộn ngang khi hẹp: đưa tab đang chọn vào tầm nhìn (không cuộn trang)
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = strip.current;
    const on = box?.querySelector<HTMLElement>("[aria-current=page]");
    if (!box || !on || box.scrollWidth <= box.clientWidth) return;
    const left = on.offsetLeft - box.offsetLeft;
    if (left < box.scrollLeft || left + on.offsetWidth > box.scrollLeft + box.clientWidth) box.scrollTo({ left: left - 8 });
  }, [pathname]);
  return (
    // Khung chung #content (app/layout.tsx) có lề trên 24px và khoảng cách 20px giữa các khối: thanh tab kéo sát lên và
    // kéo nội dung lên bằng lề âm (còn 12px mỗi phía), chỉ ở trang này, không sửa khung chung
    <nav aria-label="Đầu tư giả lập" className="-mt-1 -mb-1 flex min-w-0 items-center justify-between gap-3 sm:-mt-3 sm:-mb-2">
      <div ref={strip}
        className="flex w-fit min-w-0 items-center overflow-x-auto rounded-[9px] border border-line bg-sunken p-[3px] [scrollbar-width:none] max-sm:hidden [&::-webkit-scrollbar]:hidden">
        {tabs.map((t) => (
          <Link key={t.href} href={t.link} aria-current={t.active ? "page" : undefined}
            onClick={(e) => onPaperTabClick(e, t.link)} className={cx(SEG, t.active ? SEG_ON : SEG_OFF)}>
            {t.label}
          </Link>
        ))}
      </div>
      <MobileTabMenu tabs={tabs} current={current.label} />
      <PaperHeaderControls />
    </nav>
  );
}

/** Dưới 640px: nút ghi tên khu vực đang xem, bấm mở danh sách 5 tab (đóng bằng Esc, bấm ra ngoài hoặc chọn một tab). */
function MobileTabMenu({ tabs, current }: { tabs: { href: string; link: string; label: string; active: boolean }[]; current: string }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); button.current?.focus(); } };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("pointerdown", onDown); document.removeEventListener("keydown", onKey); };
  }, [open]);
  return (
    <div ref={box} className="relative min-w-0 sm:hidden">
      <button ref={button} type="button" aria-expanded={open} aria-controls="paper-tab-menu" onClick={() => setOpen((o) => !o)}
        aria-label={`Khu vực Đầu tư giả lập: ${current}`}
        className="inline-flex h-9 max-w-full cursor-pointer items-center gap-2 rounded-lg border border-line bg-sunken pr-2.5 pl-3 text-sm font-semibold text-fg transition-colors hover:border-line-strong focus-visible:outline-2 focus-visible:outline-pos">
        <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-pos" />
        <span className="truncate">{current}</span>
        <ChevronDown aria-hidden="true" className={cx("size-4 shrink-0 text-muted transition-transform duration-150", open && "rotate-180")} />
      </button>
      {open && (
        <ul id="paper-tab-menu" className="absolute top-full left-0 z-50 m-0 mt-1.5 flex w-52 list-none flex-col gap-0.5 rounded-xl border border-line-strong bg-raised p-1 shadow-2xl">
          {tabs.map((t) => (
            <li key={t.href}>
              <Link href={t.link} aria-current={t.active ? "page" : undefined}
                onClick={(e: MouseEvent<HTMLAnchorElement>) => { onPaperTabClick(e, t.link); setOpen(false); }}
                className={cx("flex h-10 items-center justify-between gap-3 rounded-lg px-3 text-sm transition-colors",
                  t.active ? "bg-pos-soft font-semibold text-pos" : "text-fg-2 hover:bg-surface hover:text-fg")}>
                {t.label}
                {t.active && <Check aria-hidden="true" className="size-4" />}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
