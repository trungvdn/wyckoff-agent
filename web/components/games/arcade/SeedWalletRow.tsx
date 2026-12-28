"use client";

// Ví Hạt Mầm, Giọt Sương trong bảng tài khoản (account/AccountMenu.tsx; trước 22/12/2026 là viên ví trên thanh), cùng kho
// `useSeedWallet` với Sảnh Gieo Hạt nên tự cập nhật sau mỗi ván. Hai nửa là hai link: Hạt Mầm về Sảnh Gieo Hạt, Giọt Sương
// tới tab Đổi quà. Chưa có số dư (đang tải, tải lỗi) thì giữ chỗ cùng cỡ, không hiện số 0.
import Link from "next/link";
import { Skeleton } from "@/components/ui/Skeleton";
import { fmtInt } from "@/lib/format";
import { useSeedWallet } from "@/lib/games/arcade";
import { GAMES_HREF } from "@/lib/market";
import { DEW_HINT, DewIcon, SEED_HINT, SeedIcon } from "./DewIcon";

const HALF = "flex min-h-[34px] items-center gap-1.5 rounded-lg px-1.5 text-xs whitespace-nowrap text-muted no-underline transition-colors hover:bg-set-btn focus-visible:bg-set-btn focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-fg max-md:min-h-11";
const NUM = "text-[13px] font-semibold text-fg tabular-nums";

export function SeedWalletRow() {
  const wallet = useSeedWallet();
  return (
    <div className="flex flex-wrap justify-between px-[5px]">
      <Link href={GAMES_HREF} title={SEED_HINT} className={HALF}
        aria-label={wallet ? `Hạt Mầm: ${fmtInt(wallet.balance)}. Mở Sảnh Gieo Hạt` : "Mở Sảnh Gieo Hạt"}>
        <SeedIcon inherit className="size-4 text-wallet-seed" />
        Hạt Mầm
        {wallet ? <span className={NUM}>{fmtInt(wallet.balance)}</span> : <Skeleton className="h-3 w-7" />}
      </Link>
      <Link href={`${GAMES_HREF}?muc=doi-qua`} title={DEW_HINT} className={HALF}
        aria-label={wallet ? `Giọt Sương: ${fmtInt(wallet.dew)}. Mở tab Đổi quà` : "Mở tab Đổi quà"}>
        <DewIcon inherit className="size-4 text-wallet-dew drop-shadow-none" />
        Giọt Sương
        {wallet ? <span className={NUM}>{fmtInt(wallet.dew)}</span> : <Skeleton className="h-3 w-4" />}
      </Link>
    </div>
  );
}
