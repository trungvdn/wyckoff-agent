"use client";

// Thẻ giữa của Cân Định Giá (#103), gọn trong một màn hình desktop: đầu thẻ (tên ẩn danh, ngành, bối cảnh); hàng giữa là
// chiếc cân 2 đĩa (thu nhỏ) cạnh dấu hiệu từ báo cáo (hiện trung tính để người chơi tự cân); dưới cùng là lưới 2x2 thẻ
// chỉ số so với ngành. Tạm dừng thì che số liệu.
import { Building2, ListChecks } from "lucide-react";
import { cx } from "@/components/ui/Card";
import type { ValuationCase, Verdict } from "@/lib/games/valuationCases";
import { VERDICT_TILT } from "@/lib/games/valuation";
import { MetricsBoard } from "./MetricsBoard";
import { ValuationScale } from "./ValuationScale";

export function CompanyCard({ c, lean, idle, hidden, answered }: {
  c: ValuationCase;
  /** Kết luận đang di chuột qua, hoặc đáp án đúng khi đã chốt */
  lean: Verdict | null;
  idle: boolean;
  hidden: boolean;
  /** Đã chốt: cân đang chỉ đáp án đúng */
  answered: boolean;
}) {
  return (
    <article aria-label={`Doanh nghiệp ${c.companyAlias}`} className="flex animate-game-rise flex-col overflow-hidden rounded-xl border border-line bg-surface">
      <header className="flex items-start gap-3 border-b border-line px-3 py-2.5 sm:px-4">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-verdict-fair/12 text-verdict-fair"><Building2 className="size-4.5" aria-hidden /></span>
        <div className="min-w-0 flex-1">
          <p className="m-0 text-[15px] leading-tight font-bold text-fg">{c.companyAlias}</p>
          <p className="m-0 mt-0.5 text-xs text-muted">Ngành: <span className="text-fg-2">{c.industry}</span></p>
        </div>
      </header>

      <div className={cx("flex flex-col gap-3 px-3 py-3 sm:px-4 lg:gap-2.5 lg:py-2.5", hidden && "invisible")}>
        <p className="m-0 text-[13px] leading-snug text-fg-2 italic">“{c.teaser}”</p>
        <div className="grid gap-3 sm:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] sm:items-center">
          <div className="relative rounded-xl border border-line bg-sunken/60 px-2 pt-1.5">
            {answered && (
              <span className="absolute top-1.5 left-2 rounded-full bg-raised px-2 py-0.5 text-[10px] font-semibold tracking-wide text-muted uppercase">Đáp án</span>
            )}
            <ValuationScale compact tilt={lean ? VERDICT_TILT[lean] : 0} verdict={lean} idle={idle} />
          </div>
          <div className="rounded-lg border border-line bg-sunken/70 px-3 py-2">
            <p className="m-0 mb-1 flex items-center gap-1.5 text-xs font-semibold text-fg-2">
              <ListChecks className="size-3.5 text-game-accent" aria-hidden /> Dấu hiệu từ báo cáo tài chính
            </p>
            <ul className="m-0 flex list-none flex-col gap-0.5 p-0 text-[13px] leading-snug text-fg">
              {c.signals.map((s) => (
                <li key={s} className="flex gap-2"><span aria-hidden className="mt-[7px] size-1.5 shrink-0 rounded-full bg-faint" />{s}</li>
              ))}
            </ul>
          </div>
        </div>
        <MetricsBoard c={c} />
      </div>
    </article>
  );
}
