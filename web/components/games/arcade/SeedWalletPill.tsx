"use client";

// Hai ví ở thanh trên cùng (layout/TopNav.tsx), cùng kho `useSeedWallet` với Sảnh Gieo Hạt nên tự cập nhật sau mỗi ván.
// Hai ô cùng ngôn ngữ thiết kế (cao 38px, bo `rounded-xl`, nền tối chung, icon duotone 20px nét 1,75, số in đậm trắng):
// Hạt Mầm bên trái (điểm kinh nghiệm, chỉ tăng) viền xanh lục mảnh; Giọt Sương bên phải (tài nguyên quý hiếm để đổi quà)
// khác ở viền cyan sáng hơn và ánh tỏa nhẹ. Rê chuột hoặc focus vào mỗi ví hiện giải thích.
// Hạt Mầm bấm về Sảnh Gieo Hạt, Giọt Sương bấm tới tab Đổi quà. Chưa có số dư (đang tải, tải lỗi) thì giữ chỗ cùng cỡ,
// không hiện số 0.
import Link from "next/link";
import { cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { fmtInt } from "@/lib/format";
import { useSeedWallet } from "@/lib/games/arcade";
import { GAMES_HREF } from "@/lib/market";
import { DEW_HINT, DewIcon, SEED_HINT, SeedIcon } from "./DewIcon";

const PILL = "flex h-[38px] items-center gap-2 rounded-xl border bg-pill-bg/90 px-3 text-pill-fg outline-none transition-[border-color,box-shadow] duration-150 focus-visible:ring-2 focus-visible:ring-pill-fg/70";
const NUM = "min-w-4 font-mono text-[13px] font-semibold text-pill-fg tabular-nums";
const TIP = "pointer-events-none absolute top-full right-0 z-40 mt-2 hidden w-60 rounded-lg border border-line bg-raised px-3 py-2 text-left text-xs leading-snug font-normal text-fg-2 shadow-lg group-focus-within:block group-hover:block";

export function SeedWalletPill({ className }: { className?: string }) {
  const wallet = useSeedWallet();
  return (
    <div className={cx("flex shrink-0 items-center gap-2", className)}>
      <span className="group relative">
        <Link
          href={GAMES_HREF}
          aria-label={wallet ? `Hạt Mầm: ${fmtInt(wallet.balance)}. Mở Sảnh Gieo Hạt` : "Mở Sảnh Gieo Hạt"}
          className={cx(PILL, "border-seed-pill-rim hover:border-seed/50")}
        >
          <SeedIcon className="size-5" />
          {wallet ? <span className={NUM}>{fmtInt(wallet.balance ?? 0)}</span> : <Skeleton className="h-3.5 w-8" />}
        </Link>
        <span role="tooltip" className={TIP}><b className="text-fg">Hạt Mầm.</b> {SEED_HINT}</span>
      </span>
      <span className="group relative">
        <Link
          href={`${GAMES_HREF}?muc=doi-qua`}
          aria-label={wallet ? `Giọt Sương: ${fmtInt(wallet.dew)}. Mở tab Đổi quà` : "Mở tab Đổi quà"}
          className={cx(PILL, "border-dew-pill-rim shadow-[0_0_15px_var(--color-dew-pill-glow)] hover:shadow-[0_0_20px_var(--color-dew-pill-rim)]")}
        >
          <DewIcon bright className="size-5" />
          {wallet ? <span className={NUM}>{fmtInt(wallet.dew ?? 0)}</span> : <Skeleton className="h-3.5 w-6" />}
        </Link>
        <span role="tooltip" className={TIP}><b className="text-dew">Giọt Sương.</b> {DEW_HINT}</span>
      </span>
    </div>
  );
}
