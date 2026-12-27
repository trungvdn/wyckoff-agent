// Dấu và màu của chiều tác động tới ngành, dùng chung tab Tác động và khối nhóm ngành ở Tổng quan. Hỗ trợ, gây áp lực luôn
// có mũi tên kèm chữ, không chỉ dựa vào màu.
import { ArrowDown, ArrowUp } from "lucide-react";
import { cx } from "@/components/ui/Card";
import type { Effect } from "@/lib/macroLab";

/** Tác động có chiều (yếu tố đã vượt ngưỡng, số còn mới); hai loại còn lại chỉ ghi nhận là chưa đánh giá. */
export const LIVE_EFFECTS: ReadonlySet<Effect> = new Set<Effect>(["support", "pressure", "mixed"]);
export const EFFECT_TEXT: Record<Effect, string> = { support: "text-pos", pressure: "text-neg", mixed: "text-fg-2", watch: "text-muted", unknown: "text-muted" };

export function EffectMark({ effect, small }: { effect: Effect; small?: boolean }) {
  const box = cx("inline-grid shrink-0 place-items-center rounded", small ? "size-5" : "h-[26px] w-[30px]");
  if (effect === "support" || effect === "pressure") {
    const Icon = effect === "support" ? ArrowUp : ArrowDown;
    return <span aria-hidden="true" className={cx(box, effect === "support" ? "bg-pos-soft text-pos" : "bg-neg-soft text-neg")}><Icon className="size-3.5" strokeWidth={2.5} /></span>;
  }
  if (effect === "mixed") return <span aria-hidden="true" className={cx(box, "bg-raised text-[15px] leading-none font-semibold text-fg")}>±</span>;
  if (effect === "watch") return <span aria-hidden="true" className="size-2 rounded-full border-[1.5px] border-muted" />;
  return <span aria-hidden="true" className="text-sm text-muted">?</span>;
}
