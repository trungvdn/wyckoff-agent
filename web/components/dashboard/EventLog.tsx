"use client";

// Nhật ký sự kiện ở chân thẻ biểu đồ (Wyckoff Workspace; 21/12/2026 gộp vào thẻ biểu đồ cho gọn): một hàng cuộn ngang các
// sự kiện còn hiệu lực theo thời gian, mở ra đã ở sự kiện mới nhất (bên phải), đổi mã thì cuộn mượt tới; khung đổi cỡ mà
// đang ở cuối thì vẫn ở cuối. Bấm thì mở Chi tiết sự kiện và cuộn
// biểu đồ tới phiên đó; Chế độ Giải thích bật thì tooltip có lời giải thích. Mép còn sự kiện khuất có dải mờ và nút mũi tên.
import { useEffect, useRef } from "react";
import { ScrollEdges } from "@/components/ui/ScrollEdges";
import { fmtDateShort, fmtInt, fmtPrice } from "@/lib/format";
import type { Analysis } from "@/lib/types";
import { useScrollEdges } from "@/lib/useScrollEdges";
import { useChartFocus } from "./ChartFocus";
import { glossaryOf } from "./insight";
import { useLearnMode } from "./LearnMode";
import { byDate, KindBadge } from "./wyckoffUi";

export function EventLog({ data }: { data: Analysis }) {
  const focus = useChartFocus();
  const { on: learn } = useLearnMode();
  const events = byDate(data.events.filter((e) => e.status !== "rejected"));
  const list = useRef<HTMLDivElement>(null);
  const edges = useScrollEdges(list, events.length);
  const seen = useRef(false);     // lần đầu nhảy thẳng tới cuối, các lần đổi mã sau cuộn mượt
  const atEnd = useRef(true);     // người dùng đang ở cuối hàng (chưa cuộn về sự kiện cũ)
  useEffect(() => {
    const el = list.current;
    if (!el) return;
    const smooth = seen.current && !matchMedia("(prefers-reduced-motion: reduce)").matches;
    seen.current = true;
    atEnd.current = true;
    el.scrollTo({ left: el.scrollWidth, behavior: smooth ? "smooth" : "instant" });
  }, [data]);
  // Thu gọn cột, đổi cỡ cửa sổ, chữ tải xong: bề rộng đổi mà đang ở cuối thì giữ ở cuối để sự kiện mới nhất không bị cắt
  const empty = events.length === 0;
  useEffect(() => {
    const el = list.current;
    if (!el) return;
    const toEnd = () => el.scrollTo({ left: el.scrollWidth, behavior: "instant" });
    const ro = new ResizeObserver(() => { if (atEnd.current) toEnd(); });
    ro.observe(el);
    const onUser = () => { atEnd.current = el.scrollLeft + el.clientWidth >= el.scrollWidth - 2; };
    el.addEventListener("scrollend", onUser);
    let alive = true;
    document.fonts?.ready.then(() => { if (alive && atEnd.current) toEnd(); });
    return () => { alive = false; ro.disconnect(); el.removeEventListener("scrollend", onUser); };
  }, [empty]);
  return (
    <section aria-labelledby="ws-log-h" data-event-log className="-mx-1.5 -mb-2 flex items-center gap-2 border-t border-line px-2.5 py-1.5 sm:-mx-3.5 sm:-mb-3.5 sm:px-3.5 wide:-mx-3 wide:-mb-3 wide:px-3">
      <h2 id="ws-log-h" className="m-0 flex-none text-[11px] font-semibold whitespace-nowrap text-muted">
        Nhật ký<span className="hidden sm:inline"> sự kiện</span>
        {events.length > 0 && <span className="ml-1 font-normal text-faint tabular-nums">{fmtInt(events.length)}</span>}
      </h2>
      {empty ? (
        <span className="text-xs text-faint">Engine chưa nhận diện sự kiện nào trong dữ liệu này.</span>
      ) : (
        <div className="relative min-w-0 flex-1">
        <div ref={list} className="no-scrollbar flex min-w-0 items-center gap-1.5 overflow-x-auto">
          {events.map((e) => {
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
                className="inline-flex h-9 flex-none cursor-pointer items-center gap-1.5 rounded-md border border-transparent px-1.5 text-[11px] whitespace-nowrap text-muted tabular-nums transition-colors hover:border-line-strong hover:bg-sunken aria-pressed:border-pos/60 aria-pressed:bg-pos-soft wide:h-7"
              >
                <KindBadge kind={e.kind} />
                {fmtDateShort(e.date, "full")} · {fmtPrice(e.close)}
              </button>
            );
          })}
        </div>
        <ScrollEdges target={list} edges={edges} label="nhật ký sự kiện" />
        </div>
      )}
    </section>
  );
}
