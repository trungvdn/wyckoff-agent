"use client";

// Popup kết quả quý vừa chốt (#103, khung `RoundResultModal`): lợi suất thật và lãi lỗ bằng đồng của từng lớp, tổng quý,
// nhận xét của Cố vấn Paper2Pro (code chọn theo số liệu, không khuyến nghị mua bán) và đường NAV so với hai đường tham
// chiếu. "Xem bàn phân bổ" thu popup để nhìn bản tin và bàn phân bổ phía sau.
import { Minus, MessageCircle, TrendingDown, TrendingUp } from "lucide-react";
import { cx } from "@/components/ui/Card";
import { fmtPct, fmtPct2, fmtPnl, fmtRate } from "@/lib/format";
import { ASSET_IDS, ASSET_META, equalQuarterPct, toneOf, type CycleQuarter, type CycleRun } from "@/lib/games/cycle";
import { RoundResultModal } from "../common/RoundResultModal";
import { NavChart } from "./NavChart";

export function QuarterRecap({ run, q, onNext }: { run: CycleRun; q: CycleQuarter; onNext: () => void }) {
  const last = q.quarter >= run.quarters;
  const eq = equalQuarterPct(run, q.quarter);
  const diff = eq == null ? null : Math.round((q.quarter_pct - eq) * 100) / 100;
  const Icon = q.pnl_total > 0 ? TrendingUp : q.pnl_total < 0 ? TrendingDown : Minus;
  return (
    <RoundResultModal
      tone={q.pnl_total >= 0 ? "pos" : "neg"}
      icon={<Icon className="size-5" aria-hidden />}
      eyebrow={`Kết quả quý ${q.quarter}/${run.quarters} · ${q.phase_label}`}
      title={q.title}
      aside={<p className={cx("m-0 rounded-full bg-surface/80 px-3 py-1 font-mono text-base font-bold tabular-nums", toneOf(q.pnl_total))}>{fmtPnl(q.pnl_total, q.quarter_pct)}</p>}
      ringClass="ring-game-cycle/40" width="xl" peekLabel="Xem bàn phân bổ"
      nextLabel={last ? "Xem tổng kết chu kỳ" : `Sang quý ${q.quarter + 1}`} onNext={onNext}>
      <div className="flex flex-col gap-4">
      {eq != null && diff != null && (
        <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line text-center" role="group" aria-label="So với danh mục Chia đều 25%">
          <Versus label="Danh mục của bạn" value={fmtPct2(q.quarter_pct)} tone={toneOf(q.quarter_pct)} />
          <Versus label="Chia đều 25%" value={fmtPct2(eq)} tone={toneOf(eq)} />
          <p className={cx("col-span-2 m-0 bg-surface px-4 py-2 text-sm font-semibold", diff > 0 ? "text-pos" : diff < 0 ? "text-notice-warn" : "text-ref")}>
            {diff > 0 ? "Vượt thị trường " : diff < 0 ? "Kém thị trường " : "Ngang thị trường "}
            <span className="font-mono tabular-nums">{diff === 0 ? "" : fmtPct2(diff)}</span>
          </p>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="flex flex-col gap-3">
          <table className="w-full border-collapse text-[13px]">
            <caption className="sr-only">Lợi suất và lãi lỗ từng lớp tài sản trong quý</caption>
            <thead>
              <tr className="text-left text-xs text-muted">
                <th scope="col" className="py-1.5 font-medium">Lớp tài sản</th>
                <th scope="col" className="py-1.5 text-right font-medium">Tỷ trọng</th>
                <th scope="col" className="py-1.5 pl-3 text-right font-medium">Lợi suất</th>
                <th scope="col" className="py-1.5 pl-3 text-right font-medium">Lãi / lỗ</th>
              </tr>
            </thead>
            <tbody>
              {ASSET_IDS.map((k, i) => {
                const m = ASSET_META[k];
                const r = q.returns[k];
                return (
                  <tr key={k} className="animate-game-rise border-t border-line" style={{ animationDelay: `${i * 80}ms` }}>
                    <th scope="row" className="py-2 text-left font-normal">
                      <span className="inline-flex items-center gap-2">
                        <span aria-hidden className="size-2.5 shrink-0 rounded-sm" style={{ background: m.color }} />
                        <span className="text-fg">{m.short}</span>
                      </span>
                      {k === "defensive" && <span className="block pl-[18px] text-[11px] text-muted">gồm cổ tức +{fmtRate(q.dividend_pct)}</span>}
                    </th>
                    <td className="py-2 text-right font-mono text-fg-2 tabular-nums">{fmtRate(q.weights[k])}</td>
                    <td className={cx("py-2 pl-3 text-right font-mono font-semibold tabular-nums", toneOf(r))}>{fmtPct(r)}</td>
                    <td className={cx("py-2 pl-3 text-right font-mono tabular-nums", q.weights[k] ? toneOf(q.pnl[k]) : "text-muted")}>
                      {q.weights[k] ? fmtPnl(q.pnl[k]) : "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="m-0 flex gap-2.5 rounded-lg border border-game-accent/30 bg-game-accent/10 px-3 py-2.5 text-[13px] leading-relaxed text-fg-2">
            <MessageCircle className="mt-0.5 size-4 shrink-0 text-game-accent" aria-hidden />
            <span><b className="text-fg">Cố vấn Paper2Pro:</b> {q.advisor}</span>
          </p>
        </div>
        <div className="flex flex-col gap-2">
          <h3 className="m-0 text-sm font-semibold text-fg">Tài sản so với vốn ban đầu</h3>
          <NavChart run={run} />
        </div>
      </div>

      </div>
    </RoundResultModal>
  );
}

function Versus({ label, value, tone }: { label: string; value: string; tone: string }) {
  return (
    <div className="flex flex-col gap-0.5 bg-surface px-3 py-2.5">
      <span className="text-xs text-muted">{label}</span>
      <span className={cx("font-mono text-xl font-bold tabular-nums", tone)}>{value}</span>
    </div>
  );
}
