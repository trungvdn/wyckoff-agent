"use client";

// Phần cuối của Tổng quan vĩ mô, dùng chung hai trang: các kênh tác động gọn mỗi kênh một dòng, và dải lịch ba kỳ vừa
// công bố nối với ba kỳ sắp tới. Mỗi trang tự đưa chữ vào; chi tiết nằm ở tab Tác động, tab Lịch.
import { ArrowRight } from "lucide-react";
import { cx } from "@/components/ui/Card";
import { fmtDate } from "@/lib/format";
import { LINK, StoryHead } from "./kit";

export type ImpactLine = { key: string; title: string; note: string; text: string; sectors: string[]; warn?: string | null };

export function ImpactLines({ title, lines, onLine, onAll, rid }: {
  title: string; lines: ImpactLine[]; onLine: (k: string) => void; onAll: () => void; rid: string;
}) {
  if (!lines.length) return null;
  return (
    <section aria-labelledby={`${rid}-imp-h`} className="flex min-w-0 flex-col gap-5">
      <StoryHead id={`${rid}-imp-h`} title={title} action={<button type="button" onClick={onAll} className={LINK}>Xem đủ cơ chế <ArrowRight aria-hidden="true" className="size-4" /></button>}>
        Cơ chế thường gặp, không phải kết quả thống kê hay khuyến nghị mua bán.
      </StoryHead>
      <ul className="m-0 list-none border-b border-line p-0">
        {lines.map((l) => (
          <li key={l.key} className="border-t border-line">
            <button type="button" onClick={() => onLine(l.key)}
              className="grid w-full cursor-pointer grid-cols-1 items-baseline gap-x-8 gap-y-1 py-4 text-left transition-colors duration-150 hover:bg-raised/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-macro md:grid-cols-[minmax(0,5fr)_minmax(0,8fr)_minmax(0,6fr)]">
              <span className="flex flex-col gap-0.5"><span className="text-[15px] font-semibold text-fg">{l.title}</span><span className="text-[13px] text-muted tabular-nums">{l.note}</span></span>
              <span className="text-[15px] leading-relaxed text-fg-2">{l.text}{l.warn && <span className="block text-[13px] text-notice-warn">{l.warn}</span>}</span>
              <span className="text-sm leading-relaxed text-muted">{l.sectors.join(", ")}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

export type RailItem = { key: string; day: string; when: string; name: string; note: string;
  /** mã đưa cho `onItem` khi bấm; không có thì mục chỉ để đọc */
  open?: string };

export function CalendarRail({ past, next, onItem, onAll, rid }: {
  past: RailItem[]; next: RailItem[]; onItem: (k: string) => void; onAll: () => void; rid: string;
}) {
  const items = [...past.map((e) => ({ ...e, ahead: false })), ...next.map((e) => ({ ...e, ahead: true }))];
  return (
    <section aria-labelledby={`${rid}-rail-h`} className="flex min-w-0 flex-col gap-5">
      <StoryHead id={`${rid}-rail-h`} title="Vừa công bố và sắp tới" action={<button type="button" onClick={onAll} className={LINK}>Xem cả lịch <ArrowRight aria-hidden="true" className="size-4" /></button>} />
      {items.length ? (
        <ol className="m-0 grid list-none grid-cols-2 gap-y-6 p-0 md:grid-cols-3 xl:grid-cols-6">
          {items.map((e) => {
            const body = (
              <>
                <span className="flex flex-wrap items-baseline gap-x-2 tabular-nums"><span className="text-base font-semibold text-fg">{fmtDate(e.day).slice(0, 5)}</span><span className={cx("text-xs", e.ahead ? "text-macro" : "text-muted")}>{e.when}</span></span>
                <span className="text-sm leading-snug font-medium text-fg">{e.name}</span>
                <span className="text-[13px] leading-snug text-muted tabular-nums">{e.note}</span>
              </>
            );
            const cls = "flex h-full w-full flex-col items-start gap-1 pt-3 pr-4 pb-1 text-left";
            return (
              <li key={e.key} className={cx("border-t-2", e.ahead ? "border-macro" : "border-line-strong")}>
                {e.open ? <button type="button" onClick={() => onItem(e.open!)} className={cx(cls, "cursor-pointer transition-colors duration-150 hover:bg-raised/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-macro")}>{body}</button>
                  : <div className={cls}>{body}</div>}
              </li>
            );
          })}
        </ol>
      ) : <p className="m-0 text-sm text-muted">Chưa có lịch công bố. Lịch hiện khi quản trị viên đồng bộ nguồn vĩ mô.</p>}
    </section>
  );
}
