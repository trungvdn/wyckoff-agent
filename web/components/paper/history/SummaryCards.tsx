// Thẻ so sánh thương vụ có lãi với thương vụ lỗ, và hai thẻ kết quả theo nhóm (lý do mua, thời gian giữ). Chỉ mô tả kết
// quả của chính người dùng; mọi số do /api/paper/history tính.
import { Card, cx } from "@/components/ui/Card";
import { fmtDec1, fmtDec2, fmtInt, fmtMoney, fmtPct2, fmtShare1 } from "@/lib/format";
import type { PaperReview, PaperTradeGroup, PaperTradeSide } from "@/lib/types";
import { Title } from "../assets/parts";
import { realizedTone } from "./parts";

const ROWS: { label: string; value: (s: PaperTradeSide) => string }[] = [
  { label: "Số thương vụ", value: (s) => fmtInt(s.count) },
  { label: "Bình quân", value: (s) => fmtMoney(s.avg_vnd, true) },
  { label: "Bình quân, %", value: (s) => fmtPct2(s.avg_pct) },
  { label: "Lớn nhất", value: (s) => fmtMoney(s.max_vnd, true) },
  { label: "Thời gian giữ", value: (s) => (s.avg_held == null ? "—" : `${fmtDec1(s.avg_held)} phiên`) },
  { label: "Cao nhất khi giữ", value: (s) => fmtPct2(s.avg_high_pct) },
  { label: "Thấp nhất khi giữ", value: (s) => fmtPct2(s.avg_low_pct) },
];

const Num = ({ children }: { children: string }) => <span className="font-mono text-fg tabular-nums">{children}</span>;

export function WinLossCard({ r, dim }: { r: PaperReview; dim: boolean }) {
  const { win, loss, count, min_closed, payoff, breakeven_win_pct, win_pct } = r.stats;
  return (
    <Card labelledBy="paper-winloss-h" className="wide:col-span-4">
      <Title id="paper-winloss-h" help="Lỗ gồm cả thương vụ hòa vốn. Cao nhất, thấp nhất khi giữ là bình quân mức lãi lỗ xa nhất theo giá đóng cửa trước lúc bán.">Khi lãi và khi lỗ</Title>
      <div className={cx("flex flex-1 flex-col gap-3 transition-opacity", dim && "opacity-60")}>
        <div aria-hidden="true" className="flex h-2.5 gap-0.5">
          {win.count > 0 && <span className="rounded-[3px] bg-pos" style={{ flex: win.count }} />}
          {loss.count > 0 && <span className="rounded-[3px] bg-neg" style={{ flex: loss.count }} />}
        </div>
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="text-[13px]"><th className="pb-2"><span className="sr-only">Chỉ số</span></th><th scope="col" className="pb-2 text-right font-semibold text-pos">Có lãi</th><th scope="col" className="pb-2 text-right font-semibold text-neg">Lỗ</th></tr>
          </thead>
          <tbody>
            {ROWS.map((row) => (
              <tr key={row.label} className="border-t border-line">
                <th scope="row" className="py-2 pr-2 text-left text-[13px] font-normal text-muted">{row.label}</th>
                <td className="py-2 pr-2 text-right font-mono whitespace-nowrap tabular-nums">{row.value(win)}</td>
                <td className="py-2 text-right font-mono whitespace-nowrap tabular-nums">{row.value(loss)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="m-0 mt-auto border-t border-line pt-3 text-[13px] leading-relaxed text-muted">
          {count < min_closed ? <>Mới có <Num>{fmtInt(count)}</Num> thương vụ đã bán, ít hơn <Num>{fmtInt(min_closed)}</Num> thì chưa đủ để kết luận.</>
            : payoff == null ? "Cần có cả thương vụ lãi và lỗ để so sánh."
              : <>Mỗi thương vụ lãi bù được <Num>{fmtDec2(payoff)}</Num> thương vụ lỗ. Với tỷ lệ này, cần có lãi ở khoảng <Num>{fmtShare1(breakeven_win_pct)}</Num> số thương vụ để hòa vốn; bạn đang ở <Num>{fmtShare1(win_pct)}</Num>.</>}
        </p>
      </div>
    </Card>
  );
}

export function GroupCard({ id, title, note, rows, dim }: { id: string; title: string; note: string; rows: PaperTradeGroup[]; dim: boolean }) {
  const top = Math.max(1, ...rows.map((g) => Math.abs(g.realized_vnd)));
  return (
    <Card labelledBy={id} className="gap-4">
      <div><Title id={id}>{title}</Title><p className="m-0 text-[13px] text-muted">{note}</p></div>
      <ul className={cx("m-0 flex list-none flex-col gap-3 p-0 text-sm transition-opacity", dim && "opacity-60")}>
        {rows.map((g) => {
          const up = g.realized_vnd > 0;
          return (
            <li key={g.label} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 sm:grid-cols-[minmax(0,10.5rem)_minmax(3rem,1fr)_8.5rem]">
              <span className="min-w-0">{g.label}<span className="block text-xs text-muted tabular-nums">{fmtInt(g.wins)}/{fmtInt(g.count)} có lãi</span></span>
              <span aria-hidden="true" className="relative h-3 max-sm:order-last max-sm:col-span-2">
                <span className="absolute -inset-y-1.5 left-1/2 w-px bg-line-strong" />
                <span className={cx("absolute inset-y-0", up ? "left-1/2 rounded-r bg-pos" : "right-1/2 rounded-l bg-neg")} style={{ width: `${(Math.abs(g.realized_vnd) / top) * 48}%` }} />
              </span>
              <span className={cx("text-right font-mono whitespace-nowrap tabular-nums", realizedTone(g.realized_vnd))}>
                {fmtMoney(g.realized_vnd, true)}<span className="block text-xs">{fmtPct2(g.realized_pct)}</span>
              </span>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
