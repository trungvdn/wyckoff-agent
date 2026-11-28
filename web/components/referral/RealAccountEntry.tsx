"use client";

// Chỗ mở hộp Chuyển sang tài khoản thật (#87, docs/referral.md#giao-diện): đáy menu trái, hàng đầu trang, banner sau 20
// lệnh khớp và dòng cuối trang Đầu tư giả lập. Không hiện với người chơi thử, khi admin tắt link giới thiệu hoặc khi
// người dùng đã kết nối DNSE.
import { ArrowUpRight, BadgeCheck, Flag, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/Card";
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

/** Đáy menu trái, trên thẻ tài khoản: thẻ nhỏ khi dock mở rộng, nút icon kèm nhãn nổi khi dock thu gọn. */
export function SidebarRealAccount({ active, tip }: { active: boolean; tip: (label: string) => ReactNode }) {
  return (
    <RealAccountTrigger
      placement="sidebar"
      active={active}
      render={(open) => (
        <button
          type="button"
          onClick={open}
          aria-haspopup="dialog"
          className={cx(
            "group relative mb-2 flex w-full cursor-pointer items-center gap-2.5 rounded-xl border border-line bg-surface/60 p-2.5 text-left transition-colors hover:border-pos/40 hover:bg-raised/60 focus-visible:outline-2 focus-visible:outline-pos",
            "xl:dock-collapsed:size-11 xl:dock-collapsed:justify-center xl:dock-collapsed:p-0",
          )}
        >
          <BadgeCheck aria-hidden="true" className="size-[18px] shrink-0 text-pos" />
          <span className="flex min-w-0 flex-col xl:dock-collapsed:sr-only">
            <span className="flex items-center gap-1 text-[13px] font-semibold text-fg">
              Mở tài khoản thật
              <ArrowUpRight aria-hidden="true" className="size-3.5 text-muted group-hover:text-pos" />
            </span>
            <span className="truncate text-xs text-muted">Tại công ty chứng khoán</span>
          </span>
          {tip("Mở tài khoản thật")}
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
