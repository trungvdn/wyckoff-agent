import { fmtDate } from "@/lib/format";
import type { MacroIndicator } from "@/lib/types";

/** Nguồn dữ liệu: mỗi nguồn kèm ngày công bố mới nhất của các chỉ số trên trang. */
export function SourcesBlock({ cards, rid }: { cards: MacroIndicator[]; rid: string }) {
  const by = new Map<string, string>();
  for (const c of cards) if (c.latest && c.source) by.set(c.source, (by.get(c.source) ?? "") > c.latest.published ? by.get(c.source)! : c.latest.published);
  return (
    <section aria-labelledby={`${rid}-src-h`} className="flex flex-col gap-1.5 border-t border-line pt-3 text-[13px] leading-relaxed text-muted">
      <h2 id={`${rid}-src-h`} className="m-0 text-[13px] font-semibold text-fg-2">Nguồn dữ liệu</h2>
      <p className="m-0 flex flex-wrap gap-x-4 gap-y-1 tabular-nums">
        {[...by.entries()].map(([s, d]) => <span key={s}>{s}: công bố mới nhất {fmtDate(d)}</span>)}
      </p>
      <p className="m-0">
        Chỉ gồm số đã công bố, không có số dự báo. Ngày công bố ghi &ldquo;khoảng&rdquo; là ước tính khi dựng lịch sử. Trạng thái,
        điểm nhấn tính tự động theo quy tắc ghi ở từng mục; trang chỉ mô tả diễn biến, không phải khuyến nghị đầu tư.
      </p>
    </section>
  );
}
