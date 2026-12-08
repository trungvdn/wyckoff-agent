"use client";

// Dòng xác nhận Hạt Mầm của một ván (#103, Sảnh Gieo Hạt): đã cộng vào ví chung bao nhiêu, tổng ví, hay hôm nay đã đủ
// số ván có thưởng của trò này. Giữ chỗ một dòng cố định để màn tổng kết không giật khi kết quả về.
import { Sprout } from "lucide-react";
import Link from "next/link";
import { cx } from "@/components/ui/Card";
import { fmtInt } from "@/lib/format";
import type { PlayResult } from "@/lib/games/arcade";
import { GAMES_HREF } from "@/lib/market";

export type Receipt = "pending" | "error" | "practice" | PlayResult;

export function SeedReceipt({ receipt, className }: { receipt: Receipt | null; className?: string }) {
  if (receipt == null) return null;
  let text: React.ReactNode;
  if (receipt === "pending") text = "Đang cộng Hạt Mầm vào ví…";
  else if (receipt === "error") text = "Chưa gửi được kết quả lên ví Hạt Mầm, ván này không được cộng.";
  else if (receipt === "practice") text = "Chơi lại bộ đã biết đáp án: không cộng Hạt Mầm.";
  else if (receipt.capped) text = `Hôm nay đã đủ ${fmtInt(receipt.daily_plays)} ván có thưởng của trò này, ván này không cộng Hạt Mầm.`;
  else if (receipt.seeds === 0) text = <>Ván này chưa có Hạt Mầm · tổng ví <b className="font-mono text-fg tabular-nums">{fmtInt(receipt.wallet.balance)}</b> Hạt Mầm</>;
  else text = <>Đã cộng <b className="font-mono text-medal-gold tabular-nums">+{fmtInt(receipt.seeds)}</b> vào ví · tổng <b className="font-mono text-fg tabular-nums">{fmtInt(receipt.wallet.balance)}</b> Hạt Mầm</>;
  return (
    <p role="status" className={cx("m-0 flex min-h-6 flex-wrap items-center justify-center gap-x-2 gap-y-1 text-center text-[13px] text-fg-2", className)}>
      <Sprout className="size-4 shrink-0 text-medal-gold" aria-hidden />
      <span>{text}</span>
      <Link href={GAMES_HREF} className="text-xs text-muted underline decoration-dotted underline-offset-[3px] hover:text-fg">Xem ví ở Sảnh Gieo Hạt</Link>
    </p>
  );
}
