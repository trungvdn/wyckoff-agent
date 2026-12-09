"use client";

// Chỗ mở hộp Chuyển sang tài khoản thật (#87, docs/referral.md#giao-diện): đáy menu trái, hàng đầu trang, banner sau 20
// lệnh khớp và dòng cuối trang Đầu tư giả lập. Không hiện với người chơi thử, khi admin tắt link giới thiệu hoặc khi
// người dùng đã kết nối DNSE.
import { ArrowRight, ArrowUpRight, Crown, Flag, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { HoverTip } from "@/components/ui/HoverTip";
import { dismissPartnerBanner } from "@/lib/api";
import { useReferralPartners, type ReferralPlacement } from "@/lib/referral";
import type { PartnersInfo } from "@/lib/types";
import { OpenRealAccountModal } from "./OpenRealAccountModal";

/** Nút mở hộp; `render` vẽ nút từ hàm mở. Chưa có đối tác để hiện thì không vẽ gì. */
/** `initial`: danh sách server đã tải sẵn (trang Đầu tư giả lập), để nút có từ lần vẽ đầu. */
function RealAccountTrigger({ placement, active = true, initial, render }: { placement: ReferralPlacement; active?: boolean; initial?: PartnersInfo | null; render: (open: () => void) => ReactNode }) {
  const info = useReferralPartners(active, initial);
  const [open, setOpen] = useState(false);
  if (!info) return null;
  return (
    <>
      {render(() => setOpen(true))}
      {open && <OpenRealAccountModal info={info} placement={placement} onClose={() => setOpen(false)} />}
    </>
  );
}

/** Đáy menu trái, ngay trên thẻ tài khoản: thẻ có vương miện, mô tả và nút Bắt đầu ngay khi dock mở rộng; nút icon kèm nhãn nổi
 *  khi dock thu gọn. */
export function SidebarRealAccount({ active, tip }: { active: boolean; tip: (label: string) => ReactNode }) {
  return (
    <RealAccountTrigger
      placement="sidebar"
      active={active}
      render={(open) => (
        <>
          <div className="relative isolate mb-2 flex flex-col gap-2.5 overflow-hidden rounded-2xl border border-pos/25 bg-linear-to-br from-pos/15 via-surface to-surface p-3.5 xl:dock-collapsed:hidden">
            <span aria-hidden="true" className="pointer-events-none absolute -top-10 -right-10 -z-10 size-28 rounded-full bg-pos/20 blur-2xl" />
            <p className="m-0 flex items-center gap-2 text-sm font-bold text-fg">
              <Crown aria-hidden="true" className="size-5 shrink-0 text-medal-gold" />
              Mở tài khoản thật
            </p>
            <p className="m-0 text-xs leading-relaxed text-fg-2">Giao dịch bằng tiền thật tại công ty chứng khoán đối tác.</p>
            <button
              type="button"
              onClick={open}
              aria-haspopup="dialog"
              className="inline-flex h-10 w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-pos text-sm font-semibold text-on-pos shadow-lg shadow-pos/20 transition-colors hover:bg-pos-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pos"
            >
              Bắt đầu ngay
              <ArrowRight aria-hidden="true" className="size-4" />
            </button>
          </div>
          <button
            type="button"
            onClick={open}
            aria-haspopup="dialog"
            className="group relative mb-2 hidden size-11 cursor-pointer place-items-center rounded-xl border border-pos/30 bg-pos/15 text-medal-gold transition-colors hover:bg-pos/25 focus-visible:outline-2 focus-visible:outline-pos xl:dock-collapsed:grid"
          >
            <Crown aria-hidden="true" className="size-[18px]" />
            <span className="sr-only">Mở tài khoản thật</span>
            {tip("Mở tài khoản thật")}
          </button>
        </>
      )}
    />
  );
}

/** Thanh trên cùng (layout/TopNav.tsx). `bar`: nút chính nền vàng hổ phách, chữ đậm ở vùng tiện ích, từ 768px; dưới
 *  1440px chỉ còn vương miện trong ô vuông (nhãn nổi khi rê chuột) để menu chính đủ chỗ. `drawer`: nút rộng ở đáy ngăn
 *  kéo điện thoại. */
export function TopbarRealAccount({ active, variant = "bar" }: { active: boolean; variant?: "bar" | "drawer" }) {
  return (
    <RealAccountTrigger
      placement="sidebar"
      active={active}
      render={(open) => variant === "drawer" ? (
        <button
          type="button"
          onClick={open}
          aria-haspopup="dialog"
          className="inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-pos/30 bg-pos/10 text-sm font-semibold text-fg transition-colors hover:bg-pos/20 focus-visible:outline-2 focus-visible:outline-pos"
        >
          <Crown aria-hidden="true" className="size-4 text-medal-gold" />
          Mở tài khoản thật
        </button>
      ) : (
        <button
          type="button"
          onClick={open}
          aria-haspopup="dialog"
          aria-label="Mở tài khoản thật"
          className={[
            "group relative hidden h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-cta-gold-2/60 px-3.5 md:inline-flex",
            "bg-linear-to-r from-cta-gold to-cta-gold-2 text-[13px] font-semibold whitespace-nowrap text-on-cta-gold",
            // Viền sáng mép trên và bóng vàng nhẹ; rê chuột sáng lên một chút, bấm thì lún xuống
            "shadow-[inset_0_1px_0_rgb(255_255_255/0.35),0_4px_14px_-6px_var(--color-cta-gold-2)] outline-none",
            "transition-[filter,transform,box-shadow] duration-150 hover:brightness-110 hover:shadow-[inset_0_1px_0_rgb(255_255_255/0.45),0_6px_18px_-6px_var(--color-cta-gold-2)] active:translate-y-px",
            "focus-visible:ring-2 focus-visible:ring-cta-gold focus-visible:ring-offset-2 focus-visible:ring-offset-nav-teal",
            "max-[1439px]:w-9 max-[1439px]:justify-center max-[1439px]:px-0",
          ].join(" ")}
        >
          <Crown aria-hidden="true" className="size-4 shrink-0" strokeWidth={2.25} />
          <span className="max-[1439px]:hidden">Mở tài khoản thật</span>
          <span className="min-[1440px]:hidden"><HoverTip align="end">Mở tài khoản thật</HoverTip></span>
        </button>
      )}
    />
  );
}

/** Link chữ ở hàng đầu trang Đầu tư giả lập: mép phải cùng (bên phải ô chọn tài khoản); vị trí dưới 1024px do PaperHeader
 *  bọc ngoài quyết định. */
export function PaperRealAccountLink({ initial }: { initial: PartnersInfo | null }) {
  return (
    <RealAccountTrigger
      placement="paper_account"
      initial={initial}
      render={(open) => (
        <button
          type="button"
          onClick={open}
          aria-haspopup="dialog"
          className="relative inline-flex h-10 shrink-0 cursor-pointer items-center gap-1 rounded-md px-1 text-sm font-medium text-pos transition-colors hover:text-pos-hover focus-visible:outline-2 focus-visible:outline-pos"
        >
          Mở tài khoản thật
          <ArrowUpRight aria-hidden="true" className="size-4" />
        </button>
      )}
    />
  );
}

/** Dòng cuối trang Đầu tư giả lập. */
export function PaperRealAccountFooter({ active, initial }: { active: boolean; initial: PartnersInfo | null }) {
  return (
    <RealAccountTrigger
      placement="paper_footer"
      active={active}
      initial={initial}
      render={(open) => (
        <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 border-t border-line pt-4 text-sm text-muted">
          <span>Sẵn sàng giao dịch bằng tiền thật?</span>
          <button
            type="button"
            onClick={open}
            aria-haspopup="dialog"
            className="inline-flex min-h-10 cursor-pointer items-center gap-1 rounded-md px-1 font-semibold text-pos transition-colors hover:text-pos-hover focus-visible:outline-2 focus-visible:outline-pos"
          >
            Chuyển sang tài khoản thật
            <ArrowUpRight aria-hidden="true" className="size-4" />
          </button>
        </div>
      )}
    />
  );
}

/** Banner dưới hàng đầu trang Đầu tư giả lập: hiện khi API báo `banner` (20 lệnh khớp ở tài khoản tập luyện, chưa đóng trong
 *  30 ngày). Dữ liệu server tải sẵn nên banner có từ lần vẽ đầu; đóng thì ẩn ngay, server ghi lại để 30 ngày sau mới hiện. */
export function PaperRealAccountBanner({ initial }: { initial: PartnersInfo | null }) {
  const [hidden, setHidden] = useState(false);
  if (!initial?.banner || hidden) return null;
  const dismiss = () => {
    setHidden(true);
    dismissPartnerBanner().catch(() => {});   // lỗi mạng: lần tải sau banner hiện lại, không cần báo
  };
  return (
    <RealAccountTrigger
      placement="paper_banner"
      initial={initial}
      render={(open) => (
        <div role="status" className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-xl border border-pos/30 bg-pos-soft/40 px-4 py-3">
          <p className="m-0 flex min-w-0 flex-1 basis-64 items-start gap-2 text-sm leading-relaxed text-fg">
            <Flag aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-pos" />
            Bạn đã có 20 lệnh khớp ở tài khoản tập luyện. Khi sẵn sàng, xem cách chuyển sang tài khoản thật.
          </p>
          <div className="flex shrink-0 items-center gap-2">
            <Button variant="ghost" onClick={open} aria-haspopup="dialog">Xem</Button>
            {/* Không dùng Button: cx không gộp class nên px-0 không đè được px-[18px] của Button, icon bị ép còn vài px */}
            <button
              type="button"
              onClick={dismiss}
              aria-label="Đóng thông báo"
              className="inline-flex size-11 cursor-pointer items-center justify-center rounded-lg border border-line-strong text-fg transition-colors hover:border-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pos"
            >
              <X aria-hidden="true" className="size-4 shrink-0" />
            </button>
          </div>
        </div>
      )}
    />
  );
}

/** Nút ở khung chuyển tiếp dưới bằng Cấp 3 của Giấy chứng nhận (#104); ẩn khi chưa mở link giới thiệu cho người dùng. */
/** Nút dưới khung chuẩn bị tiền thật của chứng nhận Cấp 3 (#104). `note` (công bố hoa hồng) chỉ hiện cùng nút, khi
 *  máy chủ mở link giới thiệu; không có nút thì cả khung `wrapperClassName` cũng không vẽ. */
export function CertificateRealAccount({ className, wrapperClassName, note }: { className?: string; wrapperClassName?: string; note?: ReactNode }) {
  return (
    <RealAccountTrigger
      placement="certificate"
      render={(open) => (
        <div className={wrapperClassName}>
          <button type="button" onClick={open} aria-haspopup="dialog" className={className}>
            Chuyển sang tài khoản thật
            <ArrowUpRight aria-hidden="true" className="size-4" />
          </button>
          {note}
        </div>
      )}
    />
  );
}
