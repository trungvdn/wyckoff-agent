"use client";

// Chỗ mở hộp Mở tài khoản thật (#87, docs/referral.md#giao-diện): đáy menu trái, hàng đầu trang và dòng cuối trang Đầu tư
// giả lập. Không hiện với người chơi thử, khi admin tắt link giới thiệu hoặc khi người dùng đã kết nối DNSE.
import { ArrowUpRight, BadgeCheck } from "lucide-react";
import { useState, type ReactNode } from "react";
import { cx } from "@/components/ui/Card";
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

/** Link chữ ở hàng đầu trang Đầu tư giả lập, bên trái ô chọn tài khoản. */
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
