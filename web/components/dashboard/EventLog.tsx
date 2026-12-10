"use client";

// Nhật ký sự kiện dưới biểu đồ (Wyckoff Workspace, 10/12/2026): một hàng cuộn ngang các sự kiện còn hiệu lực theo thời
// gian. Bấm thì mở Chi tiết sự kiện và cuộn biểu đồ tới phiên đó; Chế độ Giải thích bật thì tooltip có lời giải thích.
import { fmtDate, fmtPrice } from "@/lib/format";
import type { Analysis } from "@/lib/types";
import { useChartFocus } from "./ChartFocus";
import { glossaryOf } from "./insight";
import { useLearnMode } from "./LearnMode";
import { byDate, KindBadge } from "./wyckoffUi";

export function EventLog({ data }: { data: Analysis }) {
  const focus = useChartFocus();
  const { on: learn } = useLearnMode();
  const events = byDate(data.events.filter((e) => e.status !== "rejected"));
  return (
    <section aria-labelledby="ws-log-h" data-event-log className="flex items-center gap-2 overflow-x-auto rounded-[10px] border border-line bg-surface px-3 py-2.5">
      <h2 id="ws-log-h" className="m-0 mr-1 flex-none text-[11px] font-semibold whitespace-nowrap text-muted">Nhật ký sự kiện</h2>
      {events.length === 0 ? (
        <span className="text-xs text-faint">Engine chưa nhận diện sự kiện nào trong dữ liệu này.</span>
      ) : (
        events.map((e) => {
          const help = learn ? glossaryOf(e.kind) : null;
          return (
            <button
              key={e.id}
              type="button"
              onClick={() => focus?.openDetail({ id: e.id, kind: e.kind, date: e.date })}
              onMouseEnter={() => focus?.hover({ id: e.id, kind: e.kind, date: e.date })}
              onMouseLeave={() => focus?.hover(null)}
              title={help ? `${e.text}\n${help}` : e.text}
              aria-pressed={focus?.detail === e.id}
              className="inline-flex h-9 flex-none cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-sunken px-2 text-[11px] whitespace-nowrap text-muted tabular-nums transition-colors hover:border-line-strong aria-pressed:border-pos/60 wide:h-7"
            >
              <KindBadge kind={e.kind} />
              {fmtDate(e.date)} · {fmtPrice(e.close)}
            </button>
          );
        })
      )}
    </section>
  );
}
