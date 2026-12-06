"use client";

// 3 nút chốt định giá của Cân Định Giá (#103): Rẻ (xanh ngọc), Hợp lý (xanh dương), Đắt (đỏ). Di chuột hay focus vào nút
// thì cân nghiêng thử theo kết luận đó (`onPreview`). Phím 1, 2, 3 chọn nhanh.
import { Flame, Gem, Scale, type LucideIcon } from "lucide-react";
import { useSyncExternalStore } from "react";
import { cx } from "@/components/ui/Card";
import { VERDICTS, VERDICT_TONE } from "@/lib/games/valuation";
import type { Verdict } from "@/lib/games/valuationCases";

const ICON: Record<Verdict, LucideIcon> = { UNDERVALUED: Gem, FAIR: Scale, OVERVALUED: Flame };
const HINT: Record<Verdict, string> = {
  UNDERVALUED: "Giá trị nhận được nặng hơn giá phải trả",
  FAIR: "Giá tương xứng với chất lượng và tăng trưởng",
  OVERVALUED: "Thị giá phải trả nặng hơn giá trị thực",
};

/** Điện thoại: thẻ doanh nghiệp dài nên 3 nút chính nằm sâu; thanh 3 nút gọn dính đáy màn để chốt không cần cuộn.
 *  `data-floating-bottom` đẩy nút Lắng Nghe (SupportWidget) lên trên thanh. */
const LG = "(min-width: 64rem)";   // breakpoint `lg` của Tailwind, cùng chỗ đổi bố cục 2 cột
function subscribeLg(fn: () => void) {
  const mq = window.matchMedia(LG);
  mq.addEventListener("change", fn);
  return () => mq.removeEventListener("change", fn);
}

export function VerdictDock({ locked, onChoose }: { locked: boolean; onChoose: (v: Verdict) => void }) {
  // Chỉ dựng ở màn hẹp: thanh còn trong DOM thì nút Lắng Nghe bị đẩy lên cả ở màn rộng. Server coi là màn rộng.
  const wide = useSyncExternalStore(subscribeLg, () => window.matchMedia(LG).matches, () => true);
  if (wide) return null;
  return (
    <div role="group" aria-label="Chốt định giá nhanh" data-floating-bottom className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-3 gap-2 border-t border-line bg-surface/95 px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur lg:hidden">
      {VERDICTS.map((v) => {
        const Icon = ICON[v.id];
        return (
          <button key={v.id} type="button" disabled={locked} onClick={() => onChoose(v.id)}
            className={cx("flex h-12 cursor-pointer flex-col items-center justify-center rounded-lg text-on-verdict disabled:cursor-not-allowed disabled:opacity-50", VERDICT_TONE[v.id].bg)}>
            <Icon className="size-4" aria-hidden />
            <span className="text-xs font-extrabold">{v.short.toUpperCase()}</span>
          </button>
        );
      })}
    </div>
  );
}

export function VerdictButtons({ locked, onChoose, onPreview }: {
  locked: boolean;
  onChoose: (v: Verdict) => void;
  onPreview: (v: Verdict | null) => void;
}) {
  return (
    <section aria-labelledby="valuation-ask" className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-3 sm:p-4">
      <header>
        <h2 id="valuation-ask" className="m-0 text-[15px] font-bold text-fg">Chốt định giá: đắt hay rẻ?</h2>
        <p className="m-0 mt-0.5 text-xs text-muted">So từng chỉ số với ngành, đọc dấu hiệu, rồi đặt doanh nghiệp lên cân.</p>
      </header>
      <div className="flex flex-col gap-2" onMouseLeave={() => onPreview(null)}>
        {VERDICTS.map((v) => {
          const Icon = ICON[v.id];
          const tone = VERDICT_TONE[v.id];
          return (
            <button
              key={v.id} type="button" disabled={locked}
              onClick={() => onChoose(v.id)} onMouseEnter={() => onPreview(v.id)} onFocus={() => onPreview(v.id)} onBlur={() => onPreview(null)}
              className={cx(
                "group flex min-h-14 cursor-pointer items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-on-verdict transition-[transform,filter,box-shadow] duration-150",
                "hover:enabled:-translate-y-0.5 hover:enabled:brightness-110 active:enabled:translate-y-0 disabled:cursor-not-allowed disabled:opacity-50",
                "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg",
                tone.bg,
              )}
            >
              <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-on-verdict/15"><Icon className="size-5" aria-hidden /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] leading-tight font-extrabold tracking-wide">{v.label}</span>
                <span className="block text-xs leading-snug opacity-85">{HINT[v.id]}</span>
              </span>
              <kbd className="hidden size-6 shrink-0 place-items-center rounded-md border border-on-verdict/30 font-mono text-xs font-bold sm:grid">{v.key}</kbd>
            </button>
          );
        })}
      </div>
      <p className="m-0 text-xs text-muted">Phím tắt: 1 Rẻ · 2 Hợp lý · 3 Đắt · P tạm dừng. Hết giờ thì câu đó không có điểm.</p>
    </section>
  );
}
