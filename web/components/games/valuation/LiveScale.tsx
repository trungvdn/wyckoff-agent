"use client";

// Cân định giá động ở cột phải của Cân Định Giá (#103), ngay trên 3 nút chốt: rê chuột hay focus vào Rẻ / Hợp lý / Đắt thì
// cân nghiêng thử về phía đó; chốt xong thì khóa theo đáp án thật (kể cả khi chọn sai hay hết giờ). Dòng chú thích dưới cân
// nói rõ đang xem thử hay đã khóa để người chơi không nhầm cân nghiêng với đáp án.
import { Lock } from "lucide-react";
import { cx } from "@/components/ui/Card";
import { VERDICT_SHORT, VERDICT_TILT, VERDICT_TONE } from "@/lib/games/valuation";
import type { Verdict } from "@/lib/games/valuationCases";
import { ValuationScale } from "./ValuationScale";

export function LiveScale({ lean, locked, idle }: {
  /** Kết luận đang xem thử, hoặc đáp án đúng khi đã chốt */
  lean: Verdict | null;
  /** Đã chốt: cân khóa theo đáp án thật */
  locked: boolean;
  idle: boolean;
}) {
  const tone = lean ? VERDICT_TONE[lean] : null;
  return (
    <section aria-label="Cân định giá" className="game-card relative overflow-hidden rounded-xl px-3 pt-3 pb-2.5">
      <div className="flex items-center justify-between gap-2">
        <p className="m-0 text-xs font-semibold tracking-wide text-muted uppercase">Cân định giá</p>
        <span className={cx(
          "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold transition-colors",
          locked && lean ? cx(tone?.border, tone?.text) : "border-line text-muted",
        )}>
          {locked && <Lock className="size-3" aria-hidden />}
          {locked && lean ? `Đáp án: ${VERDICT_SHORT[lean]}` : lean ? `Xem thử: ${VERDICT_SHORT[lean]}` : "Đang chờ bạn chốt"}
        </span>
      </div>
      <ValuationScale compact tilt={lean ? VERDICT_TILT[lean] : 0} verdict={lean} idle={idle} />
      <div className="mt-1 grid grid-cols-2 gap-2 text-center text-[11px] text-muted">
        <span>◀ Nội tại vượt trội</span>
        <span>Thị giá bong bóng ▶</span>
      </div>
    </section>
  );
}
