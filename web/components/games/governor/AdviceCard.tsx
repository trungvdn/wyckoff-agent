// Lựa chọn tối ưu của hệ thống cho một quý của Thống Đốc Ngân Hàng (#103): đặt cạnh lựa chọn của người chơi, kèm lý do từng việc.
// Hiện ở bàn thống đốc sau khi chốt quý và ở tổng kết. Cách tính: `advise` ở lib/games/governorEvents.ts.
import { Megaphone, SlidersHorizontal, Sparkles, CircleDollarSign, type LucideIcon } from "lucide-react";
import { cx } from "@/components/ui/Card";
import { PEOPLE, fmtNotch, reasonsOf, type QuarterLog, type ReasonKind } from "@/lib/games/governor";
import type { Levels, Plan } from "@/lib/games/governorEvents";

const ICONS: Record<ReasonKind, LucideIcon> = { rate: SlidersHorizontal, dollar: CircleDollarSign, calm: Megaphone };
const ROWS: { kind: ReasonKind; label: string; show: (p: Plan) => string }[] = [
  { kind: "rate", label: "Lãi suất", show: (p) => fmtNotch(p.notch) },
  { kind: "dollar", label: "Đô la dự trữ", show: (p) => (p.dollar < 0 ? "Bán" : p.dollar > 0 ? "Mua" : "Không") },
  { kind: "calm", label: "Trấn an", show: (p) => (p.calm >= 0 ? PEOPLE[p.calm].name : "Không") },
];

export function AdviceCard({ log, next, className }: { log: QuarterLog; /** Tin quý sau, để nói lý do */ next: Levels | undefined; className?: string }) {
  const { plan: pick, best, yours } = log.advice;
  const lost = best - yours;
  const same = ROWS.every((r) => r.show(pick) === r.show(log.plan));
  return (
    <div className={cx("flex flex-col gap-2.5", className)}>
      <h3 className="m-0 flex items-center gap-2 text-[17px] leading-tight font-bold text-fg">
        <Sparkles className="size-5 shrink-0 text-game-governor" aria-hidden />
        {same ? "Bạn chọn đúng như hệ thống" : lost > 0 ? <span>Hệ thống giữ thêm được <span className="tabular-nums">{lost}</span> quý yên</span> : "Khác hệ thống nhưng tốt ngang nhau"}
      </h3>
      <table className="w-full table-fixed border-collapse text-[15px]">
        <thead>
          <tr className="text-left text-[13px] text-muted">
            <th scope="col" className="w-[38%] pb-1 font-medium"><span className="sr-only">Việc</span></th>
            <th scope="col" className="pb-1 font-medium">Bạn</th>
            <th scope="col" className="rounded-t-lg bg-game-governor/15 px-2.5 pt-1 pb-1 font-semibold text-fg">Hệ thống</th>
          </tr>
        </thead>
        <tbody>
          {ROWS.map((r) => {
            const mine = r.show(log.plan), theirs = r.show(pick);
            return (
              <tr key={r.kind} className="border-t border-line tabular-nums">
                <th scope="row" className="py-1.5 text-left font-medium text-fg-2">{r.label}</th>
                <td className={cx("py-1.5", mine === theirs ? "text-fg" : "text-muted")}>{mine}</td>
                <td className="bg-game-governor/15 px-2.5 py-1.5 font-bold text-fg">{theirs}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <ul className="m-0 grid list-none gap-1.5 p-0" aria-label="Vì sao hệ thống chọn vậy">
        {reasonsOf(log.start, pick, next).map((r) => {
          const Icon = ICONS[r.kind];
          return <li key={r.kind} className="flex gap-2.5 text-[15px] leading-snug text-fg-2"><Icon className="mt-0.5 size-[18px] shrink-0 text-medal-gold" aria-hidden /><span><b className="text-fg">{r.what}:</b> {r.why}</span></li>;
        })}
      </ul>
      <p className="m-0 text-[13px] leading-snug text-muted">Hệ thống thử mọi cách và biết trước tin các quý sau. Bạn chỉ có tin đồn.</p>
    </div>
  );
}
