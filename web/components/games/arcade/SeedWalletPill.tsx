"use client";

// Ví Hạt Mầm ở thanh trên cùng (layout/TopNav.tsx): số dư của ví chung (#103, `useSeedWallet`, cùng kho với Sảnh Gieo
// Hạt nên tự cập nhật sau mỗi ván), bấm thì về Sảnh Gieo Hạt. Chưa có số dư (đang tải, hoặc tải lỗi) thì giữ chỗ cùng
// cỡ, không hiện số 0; nút vẫn là link về sảnh.
import { Sprout } from "lucide-react";
import Link from "next/link";
import { cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { fmtInt } from "@/lib/format";
import { useSeedWallet } from "@/lib/games/arcade";
import { GAMES_HREF } from "@/lib/market";

export function SeedWalletPill({ className }: { className?: string }) {
  const wallet = useSeedWallet();
  const label = wallet ? `Ví Hạt Mầm: ${fmtInt(wallet.balance)} hạt. Mở Sảnh Gieo Hạt` : "Mở Sảnh Gieo Hạt";
  return (
    <Link
      href={GAMES_HREF}
      aria-label={label}
      title="Ví Hạt Mầm"
      className={cx(
        "flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-cta-gold/25 bg-nav-well pr-3 pl-2.5 text-fg outline-none",
        "transition-colors duration-150 hover:border-cta-gold/45 hover:bg-nav-well-hover focus-visible:ring-2 focus-visible:ring-fg/70",
        className,
      )}
    >
      <Sprout aria-hidden="true" className="size-4 flex-none text-medal-gold-fg" />
      {wallet ? (
        <span className="min-w-6 font-mono text-[13px] font-semibold tabular-nums">{fmtInt(wallet.balance)}</span>
      ) : (
        <Skeleton className="h-3.5 w-8" />
      )}
    </Link>
  );
}
