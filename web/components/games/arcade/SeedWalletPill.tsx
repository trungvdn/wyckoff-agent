"use client";

// Ví ở thanh trên cùng (layout/TopNav.tsx), cùng kho `useSeedWallet` với Sảnh Gieo Hạt nên tự cập nhật sau mỗi ván.
// Một viên gộp (10/12/2026, thay hai ô rời): cao 36px, nền bán trong suốt và viền mảnh của thanh (`nav-chip`, `nav-edge`),
// Hạt Mầm (điểm kinh nghiệm, icon xanh ngọc) | vạch dọc mảnh | Giọt Sương (tài nguyên đổi quà, icon xanh dương nhạt);
// Mỗi nửa là một link riêng có giải thích khi rê chuột hoặc focus: Hạt Mầm về Sảnh Gieo Hạt, Giọt Sương tới tab Đổi quà.
// Chưa có số dư (đang tải, tải lỗi) thì giữ chỗ cùng cỡ, không hiện số 0.
import Link from "next/link";
import { cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { fmtInt } from "@/lib/format";
import { useSeedWallet } from "@/lib/games/arcade";
import { GAMES_HREF } from "@/lib/market";
import { DEW_HINT, DewIcon, SEED_HINT, SeedIcon } from "./DewIcon";

const HALF = "flex h-full items-center gap-1.5 px-2.5 outline-none rounded-full transition-colors duration-150 hover:bg-nav-chip-hover focus-visible:bg-nav-chip-hover focus-visible:ring-2 focus-visible:ring-fg/70";
const NUM = "min-w-3 text-[13px] font-semibold text-wallet-num tabular-nums";
const TIP = "pointer-events-none absolute top-full right-0 z-40 mt-2 hidden w-60 rounded-lg border border-line bg-raised px-3 py-2 text-left text-xs leading-snug font-normal text-fg-2 shadow-lg group-focus-within:block group-hover:block";

export function SeedWalletPill({ className }: { className?: string }) {
  const wallet = useSeedWallet();
  return (
    <div className={cx("flex h-9 shrink-0 items-center rounded-full border border-nav-edge bg-nav-chip p-0.5", className)}>
      <span className="group relative h-full">
        <Link
          href={GAMES_HREF}
          aria-label={wallet ? `Hạt Mầm: ${fmtInt(wallet.balance)}. Mở Sảnh Gieo Hạt` : "Mở Sảnh Gieo Hạt"}
          className={HALF}
        >
          <SeedIcon inherit className="size-[18px] text-wallet-seed drop-shadow-sm motion-safe:transition-transform motion-safe:group-hover:scale-110" />
          {wallet ? <span className={NUM}>{fmtInt(wallet.balance ?? 0)}</span> : <Skeleton className="h-3 w-7" />}
        </Link>
        <span role="tooltip" className={TIP}><b className="text-fg">Hạt Mầm.</b> {SEED_HINT}</span>
      </span>
      <span aria-hidden="true" className="mx-0.5 h-4 w-px shrink-0 bg-nav-divider" />
      <span className="group relative h-full">
        <Link
          href={`${GAMES_HREF}?muc=doi-qua`}
          aria-label={wallet ? `Giọt Sương: ${fmtInt(wallet.dew)}. Mở tab Đổi quà` : "Mở tab Đổi quà"}
          className={HALF}
        >
          <DewIcon inherit className="size-[18px] text-wallet-dew motion-safe:transition-transform motion-safe:group-hover:scale-110" />
          {wallet ? <span className={NUM}>{fmtInt(wallet.dew ?? 0)}</span> : <Skeleton className="h-3 w-4" />}
        </Link>
        <span role="tooltip" className={TIP}><b className="text-fg">Giọt Sương.</b> {DEW_HINT}</span>
      </span>
    </div>
  );
}
