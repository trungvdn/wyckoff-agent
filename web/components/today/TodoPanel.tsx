// Khung Cần bạn xem: việc do server gom và xếp (wyckoff/today.py::rank_todos). Chỉ báo trạng thái quy tắc người dùng tự đặt,
// lệnh chờ, việc có hạn; không khuyên mua bán.
import { ChevronRight, CircleCheck, Clock3, Gift, ShieldAlert, ShieldQuestion, Sprout, Target, Trophy, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { cx } from "@/components/ui/Card";
import type { TodayData, TodayTodo } from "@/lib/today";

const ICON: Record<string, LucideIcon> = {
  loss_met: ShieldAlert, holding_loss_met: ShieldAlert, loss_near: ShieldAlert, holding_loss_near: ShieldAlert,
  profit_met: Target, holding_profit_met: Target, profit_near: Target, holding_profit_near: Target,
  contest: Trophy, orders: Clock3, unchecked: ShieldQuestion, no_loss: ShieldQuestion, journey: Gift, pulse: Sprout,
};
const TONE: Record<TodayTodo["tone"], string> = { neg: "text-neg", pos: "text-pos", warn: "text-notice-warn", info: "text-muted" };

export function TodoPanel({ todos }: { todos: TodayData["todos"] }) {
  const rest = todos.count - todos.items.length;
  return (
    <section aria-labelledby="viec-can-xem" className="flex min-w-0 flex-col rounded-xl border border-line bg-surface">
      <h2 id="viec-can-xem" className="m-0 flex items-baseline justify-between gap-3 px-5 pt-5 pb-3 text-lg font-semibold tracking-tight text-fg">
        Cần bạn xem
        {todos.count > 0 && <span className="text-sm font-medium text-muted tabular-nums">{todos.count} việc</span>}
      </h2>
      {todos.items.length > 0 ? (
        <ul className="m-0 flex list-none flex-col p-0 pb-2">
          {todos.items.map((t, i) => {
            const Icon = ICON[t.kind] ?? Clock3;
            return (
              <li key={`${t.kind}-${i}`} className="border-t border-line">
                <Link href={t.href} className="group flex min-h-16 items-start gap-3 px-5 py-3.5 transition-colors hover:bg-raised focus-visible:-outline-offset-2">
                  <Icon aria-hidden="true" strokeWidth={1.75} className={cx("mt-0.5 size-[18px] shrink-0", TONE[t.tone])} />
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="text-[15px] leading-snug font-medium text-pretty text-fg tabular-nums">{t.title}</span>
                    {t.detail && <span className="text-[13px] leading-relaxed text-pretty text-muted tabular-nums">{t.detail}</span>}
                    <span className="sr-only">{t.action}</span>
                  </span>
                  <ChevronRight aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-faint transition-transform duration-150 group-hover:translate-x-0.5 motion-reduce:transform-none" />
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="flex flex-1 flex-col items-start justify-center gap-2 border-t border-line px-5 py-8">
          <CircleCheck aria-hidden="true" strokeWidth={1.75} className={cx("size-6", todos.partial ? "text-muted" : "text-pos")} />
          <p className="m-0 text-[15px] font-medium text-fg">{todos.partial ? "Chưa kiểm tra được hết" : "Không có việc nào đang chờ"}</p>
          <p className="m-0 text-[13px] leading-relaxed text-pretty text-muted">
            {todos.partial ? "Một phần dữ liệu chưa tải được nên danh sách này có thể thiếu."
              : "Quy tắc bán đạt, lệnh chờ khớp, hạn của giải đấu sẽ hiện ở đây."}
          </p>
        </div>
      )}
      {todos.items.length > 0 && (rest > 0 || todos.partial) && (
        <p className="m-0 border-t border-line px-5 py-3 text-[13px] text-muted tabular-nums">
          {rest > 0 && `Còn ${rest} việc khác, xem ở từng trang.`} {todos.partial && "Một phần dữ liệu chưa tải được, danh sách có thể thiếu."}
        </p>
      )}
    </section>
  );
}
