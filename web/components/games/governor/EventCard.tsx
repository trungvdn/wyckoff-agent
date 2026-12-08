"use client";

// Thẻ biến cố của quý (#103, Thống Đốc Ngân Hàng): phạm vi (Việt Nam / Toàn cầu), quý, tiêu đề và một câu bối cảnh.
// Viền trái màu chủ đề trò; tạm dừng thì che nội dung.
import { Globe2, Landmark } from "lucide-react";
import { cx } from "@/components/ui/Card";
import type { GovEvent } from "@/lib/games/governorEvents";

export function EventCard({ event, index, total, hidden }: { event: GovEvent; index: number; total: number; hidden?: boolean }) {
  const Icon = event.scope === "Toàn cầu" ? Globe2 : Landmark;
  return (
    <article aria-labelledby={`gov-event-${event.id}`} className="game-card-hi relative overflow-hidden rounded-2xl border-l-4 border-game-governor px-4 py-4 sm:px-5">
      <div aria-hidden className="pointer-events-none absolute -top-20 -right-16 size-56 rounded-full bg-game-governor/10 blur-3xl" />
      <div className="relative flex flex-col gap-2">
        <p className="m-0 flex flex-wrap items-center gap-2 text-xs font-semibold text-muted">
          <span className="inline-flex items-center gap-1 rounded-full border border-game-governor/40 bg-game-governor/10 px-2 py-0.5 text-game-governor">
            <Icon className="size-3.5" aria-hidden />{event.scope}
          </span>
          <span className="tabular-nums">Quý {index + 1}/{total}</span>
          {event.when !== event.scope && <span className="font-mono text-fg-2 tabular-nums">{event.when}</span>}
        </p>
        <h2 id={`gov-event-${event.id}`} className={cx("m-0 text-xl leading-snug font-black text-fg sm:text-2xl", hidden && "blur-sm select-none")}>{event.title}</h2>
        <p className={cx("m-0 max-w-[68ch] text-[15px] leading-relaxed text-fg-2", hidden && "blur-sm select-none")}>{event.brief}</p>
      </div>
    </article>
  );
}
