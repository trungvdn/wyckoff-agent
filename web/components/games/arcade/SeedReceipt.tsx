"use client";

// Dòng xác nhận Hạt Mầm của một ván (#103, Sảnh Gieo Hạt): đã cộng vào ví chung bao nhiêu, tổng ví, hay hôm nay đã đủ
// số ván có thưởng của trò này. Thử thách Thực chiến (`challenge`) có thêm dòng Giọt Sương: nhận bao nhiêu, hoặc lý do
// chưa nhận (chưa đạt bậc, trò này hôm nay đã nhận, đủ trần ngày). Giữ chỗ cố định để màn tổng kết không giật khi kết quả về.
import { Sprout } from "lucide-react";
import { DewIcon } from "./DewIcon";
import Link from "next/link";
import { cx } from "@/components/ui/Card";
import { fmtInt } from "@/lib/format";
import type { PlayResult } from "@/lib/games/arcade";
import { GAMES_HREF } from "@/lib/market";

export type Receipt = "pending" | "error" | "practice" | PlayResult;

export const DEW_NOTE: Record<string, string> = {
  not_met: "Chưa đạt bậc Giọt Sương của thử thách này.",
  game_done: "Hôm nay bạn đã nhận Giọt Sương từ trò này, mai quay lại nhé.",
  day_cap: "Hôm nay đã đủ trần Giọt Sương.",
  duplicate: "Ván này đã được tính trước đó.",
};

export function SeedReceipt({ receipt, challenge = false, className }: { receipt: Receipt | null; challenge?: boolean; className?: string }) {
  if (receipt == null) return null;
  const done = typeof receipt === "object" ? receipt : null;
  const dewLine = challenge && done ? (
    done.dew > 0
      ? <><DewIcon className="size-4" /><span>Giọt Sương <b className="font-mono text-dew tabular-nums">+{fmtInt(done.dew)}</b> · ví <b className="font-mono text-dew tabular-nums">{fmtInt(done.wallet.dew)}</b></span></>
      : <><DewIcon className="size-4 opacity-50" /><span className="text-muted">{DEW_NOTE[done.dew_note ?? "not_met"] ?? DEW_NOTE.not_met}</span></>
  ) : null;
  let text: React.ReactNode;
  if (receipt === "pending") text = "Đang cộng Hạt Mầm vào ví…";
  else if (receipt === "error") text = "Chưa gửi được kết quả lên ví Hạt Mầm, ván này không được cộng.";
  else if (receipt === "practice") text = "Chơi lại bộ đã biết đáp án: không cộng Hạt Mầm.";
  else if (receipt.capped) text = `Hôm nay đã đủ ${fmtInt(receipt.daily_plays)} ván có thưởng của trò này, ván này không cộng Hạt Mầm.`;
  else if (receipt.seeds === 0) text = <>Ván này chưa có Hạt Mầm · tổng ví <b className="font-mono text-fg tabular-nums">{fmtInt(receipt.wallet.balance)}</b> Hạt Mầm</>;
  else text = <>Đã cộng <b className="font-mono text-pos tabular-nums">+{fmtInt(receipt.seeds)}</b> vào ví · tổng <b className="font-mono text-fg tabular-nums">{fmtInt(receipt.wallet.balance)}</b> Hạt Mầm</>;
  return (
    <div role="status" className={cx("flex flex-col items-center gap-1", className)}>
      <p className="m-0 flex min-h-6 flex-wrap items-center justify-center gap-x-2 gap-y-1 text-center text-[13px] text-fg-2">
        <Sprout className="size-4 shrink-0 text-pos" aria-hidden />
        <span>{text}</span>
        <Link href={GAMES_HREF} className="text-xs text-muted underline decoration-dotted underline-offset-[3px] hover:text-fg">Xem ví ở Sảnh Gieo Hạt</Link>
      </p>
      {dewLine && <p className="m-0 flex min-h-6 flex-wrap items-center justify-center gap-x-2 text-center text-[13px] text-fg-2">{dewLine}</p>}
    </div>
  );
}
