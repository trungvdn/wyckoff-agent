"use client";

// 3 nút chốt định giá của Cân Định Giá (#103), kiểu thẻ chiến thuật tối: nền game-card, viền màu theo kết luận (Rẻ xanh
// ngọc, Hợp lý xanh dương, Đắt đỏ cam), rê chuột thì phát sáng. Rê chuột hay focus thì cân (LiveScale) nghiêng thử
// (`onPreview`). Phím 1, 2, 3 chọn nhanh.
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
/** Viền, quầng sáng khi rê và phím tắt theo kết luận (token màu, không hex) */
const EDGE: Record<Verdict, string> = {
  UNDERVALUED: "border-verdict-cheap/45 hover:enabled:border-verdict-cheap hover:enabled:shadow-[0_0_26px_-8px_var(--color-verdict-cheap)] focus-visible:shadow-[0_0_26px_-8px_var(--color-verdict-cheap)]",
  FAIR: "border-verdict-fair/45 hover:enabled:border-verdict-fair hover:enabled:shadow-[0_0_26px_-8px_var(--color-verdict-fair)] focus-visible:shadow-[0_0_26px_-8px_var(--color-verdict-fair)]",
  OVERVALUED: "border-verdict-rich/45 hover:enabled:border-verdict-rich hover:enabled:shadow-[0_0_26px_-8px_var(--color-verdict-rich)] focus-visible:shadow-[0_0_26px_-8px_var(--color-verdict-rich)]",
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
        const tone = VERDICT_TONE[v.id];
        return (
          <button key={v.id} type="button" disabled={locked} onClick={() => onChoose(v.id)}
            className={cx("game-card flex h-12 cursor-pointer flex-col items-center justify-center rounded-lg border-2 disabled:cursor-not-allowed disabled:opacity-50", tone.text, EDGE[v.id])}>
            <Icon className="size-4" aria-hidden />
            <span className="text-xs font-extrabold">{v.short.toUpperCase()}</span>
          </button>
        );
      })}
    </div>
  );
}

export function VerdictButtons({ locked, chosen = null, onChoose, onPreview }: {
  locked: boolean;
  /** Lựa chọn đã chốt của lượt này: giữ rõ nét và gắn nhãn "Bạn chốt" khi các nút khóa */
  chosen?: Verdict | null;
  onChoose: (v: Verdict) => void;
  onPreview: (v: Verdict | null) => void;
}) {
  return (
    <section aria-labelledby="valuation-ask" className="game-card flex flex-col gap-3 rounded-xl p-3 sm:p-4">
      <header>
        <h2 id="valuation-ask" className="m-0 text-[15px] font-bold text-fg">Chốt định giá: đắt hay rẻ?</h2>
        <p className="m-0 mt-0.5 text-xs text-muted">So từng chỉ số với ngành, đọc bối cảnh, rồi đặt doanh nghiệp lên cân.</p>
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
                "group flex min-h-14 cursor-pointer items-center gap-3 rounded-xl border-2 bg-sunken/60 px-3 py-2.5 text-left transition-[transform,box-shadow,border-color] duration-150",
                "hover:enabled:-translate-y-0.5 active:enabled:translate-y-0 disabled:cursor-not-allowed disabled:opacity-50",
                "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg",
                EDGE[v.id],
                chosen === v.id && "relative disabled:opacity-100",
              )}
            >
              <span className={cx("grid size-9 shrink-0 place-items-center rounded-lg", tone.soft, tone.text)}><Icon className="size-5" aria-hidden /></span>
              <span className="min-w-0 flex-1">
                <span className={cx("block text-[15px] leading-tight font-extrabold tracking-wide", tone.text)}>{v.label}</span>
                <span className="block text-xs leading-snug text-muted">{HINT[v.id]}</span>
              </span>
              {chosen === v.id && <span className="shrink-0 rounded-full bg-raised px-2 py-0.5 text-[11px] font-semibold text-fg">Bạn chốt</span>}
              <kbd className={cx("hidden size-7 shrink-0 place-items-center rounded-md border-b-2 border-line-strong bg-game-elev-3 font-mono text-xs font-bold sm:grid", tone.text)}>{v.key}</kbd>
            </button>
          );
        })}
      </div>
      <p className="m-0 text-xs text-muted">Phím tắt: 1 Rẻ · 2 Hợp lý · 3 Đắt · P tạm dừng · Enter câu tiếp theo. Hết giờ thì câu đó không có điểm.</p>
    </section>
  );
}
