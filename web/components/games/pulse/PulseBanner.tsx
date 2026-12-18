"use client";

// Banner nhắc Dự Đoán Phiên Mai (#103) ở trang Hôm nay và Thị trường: chưa gieo thì đếm ngược tới giờ chốt sổ, đã gieo thì
// chuỗi ngày, phiếu vừa chấm thì kết quả. Tự tải `/api/games/pulse/summary`; lỗi (phiên chơi thử, máy chủ chưa sẵn sàng)
// thì không hiện gì.
import { ArrowRight, Flame, Sprout } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { cx } from "@/components/ui/Card";
import { getPulseSummary } from "@/lib/api";
import { fmtCountdown, fmtDateShort, fmtHourMinute, fmtInt } from "@/lib/format";
import type { PulseSummary } from "@/lib/games/pulse";
import { PULSE_GAME_HREF } from "@/lib/market";
import { clockOffset, useServerNow } from "./useServerNow";

/** `compact`: nút nhắc gọn một dòng (trang Vĩ mô Thế giới đặt ở hàng tab), cùng số liệu và đích với banner. */
export function PulseBanner({ className, compact }: { className?: string; compact?: boolean }) {
  const [data, setData] = useState<PulseSummary | null>(null);
  const [offset, setOffset] = useState(0);

  useEffect(() => {
    const ac = new AbortController();
    getPulseSummary(ac.signal).then((d) => { setOffset(clockOffset(d.now)); setData(d); }).catch(() => setData(null));
    return () => ac.abort();
  }, []);
  const now = useServerNow(offset);
  if (!data) return null;

  const open = data.status === "open";
  const resolved = data.last?.status === "resolved" && !open;
  let title: string;
  let detail: string;
  if (open && !data.voted) {
    title = `Dự đoán phiên ${fmtDateShort(data.day)}: bạn chưa gieo hạt`;
    detail = `Chốt sổ sau ${fmtCountdown(Date.parse(data.lock_at) - now)}`;
  } else if (open) {
    title = `Đã gieo phiếu phiên ${fmtDateShort(data.day)}`;
    detail = `Đổi lựa chọn được tới ${fmtHourMinute(data.lock_at)} ${fmtDateShort(data.lock_at)}`;
  } else if (resolved && data.last) {
    title = `Kết quả phiên ${fmtDateShort(data.last.day)}: đúng ${fmtInt(data.last.correct)}/3 câu`;
    detail = `+${fmtInt(data.last.seeds)} Hạt Mầm · phiếu mới mở ${fmtHourMinute(data.opens_at)}`;
  } else {
    title = "Dự Đoán Phiên Mai";
    detail = `Phiếu phiên ${fmtDateShort(data.day)} mở lúc ${fmtHourMinute(data.opens_at)}`;
  }
  const cta = open && !data.voted ? "Gieo hạt ngay" : "Xem trò chơi";

  if (compact) {
    const todo = open && !data.voted;
    return (
      <Link href={PULSE_GAME_HREF} title={`${title} · ${detail}`}
        className={cx("inline-flex h-7 max-w-64 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium whitespace-nowrap no-underline transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-macro",
          todo ? "border-pos/40 bg-pos/10 text-pos hover:bg-pos/15" : "border-line-strong text-fg-2 hover:bg-raised", className)}>
        <Sprout aria-hidden className="size-3.5 shrink-0" />
        <span className="truncate">{todo ? `Dự đoán phiên ${fmtDateShort(data.day)}` : "Dự Đoán Phiên Mai"}</span>
        <span className="sr-only">: {title}. {detail}</span>
      </Link>
    );
  }

  return (
    <Link href={PULSE_GAME_HREF}
      className={cx("group flex items-center gap-3 rounded-xl border px-3 py-2.5 no-underline transition-colors duration-150 sm:px-4",
        open && !data.voted ? "border-pos/50 bg-pos/10 hover:bg-pos/15" : "border-line bg-surface hover:bg-raised", className)}>
      <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-lg bg-medal-gold/15 text-medal-gold">
        <Sprout className="size-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold text-fg">{title}</span>
        <span className="block truncate font-mono text-xs text-muted tabular-nums">{detail}</span>
      </span>
      {data.streak > 0 && (
        <span className="hidden shrink-0 items-center gap-1 text-xs font-semibold text-fg-2 sm:inline-flex" title="Chuỗi điểm danh">
          <Flame aria-hidden className="size-3.5 text-neg" />{fmtInt(data.streak)} ngày
        </span>
      )}
      <span className={cx("inline-flex shrink-0 items-center gap-1 text-sm font-semibold", open && !data.voted ? "text-pos" : "text-fg-2")}>
        <span className="hidden sm:inline">{cta}</span><ArrowRight aria-hidden className="size-4 transition-transform group-hover:translate-x-0.5" />
      </span>
    </Link>
  );
}
