// Tab Lịch sử của Đầu tư giả lập (#85): sổ cái tiền, lệnh đã khớp, lãi lỗ đã chốt của tài khoản ảo hiện tại.
import { ExportLink } from "@/components/forward/ForwardTestView";
import { Card, CardHeader, Eyebrow, cx } from "@/components/ui/Card";
import { PAPER_EXPORT_FILLS, withPaperAccount } from "@/lib/api";
import { fmtDate, fmtDateTime, fmtInt, fmtMillion, fmtPrice, fmtVnd } from "@/lib/format";
import type { PaperHistory } from "@/lib/types";
import { LEDGER, SIDE } from "./labels";
import { usePaperAccount } from "./PaperAccount";

const tone = (x: number) => (x === 0 ? "text-fg" : x > 0 ? "text-pos" : "text-neg");

export function PaperHistoryView({ data: d }: { data: PaperHistory }) {
  const account = usePaperAccount();
  const ledger = [...d.ledger].reverse();
  const fills = [...d.fills].reverse();
  return (
    <main className="flex flex-col gap-4 sm:gap-5">
      <Card labelledBy="paper-realized-h">
        <Eyebrow id="paper-realized-h">Lãi lỗ đã chốt</Eyebrow>
        <p className={cx("m-0 font-mono text-xl font-semibold tabular-nums", tone(d.realized_total))}>{fmtMillion(d.realized_total, true)}</p>
        {d.realized.length > 0 && (
          <ul className="m-0 flex list-none flex-wrap gap-x-5 gap-y-1 p-0 text-sm">
            {d.realized.map((r) => (
              <li key={r.symbol}>{r.symbol} <span className={cx("font-mono tabular-nums", tone(r.realized_vnd))}>{fmtMillion(r.realized_vnd, true)}</span></li>
            ))}
          </ul>
        )}
        <p className="m-0 text-xs text-muted">Sau phí mua, phí bán và thuế bán, tính trên giá vốn bình quân. Tài khoản mở ngày {fmtDate(d.account.created)}.</p>
      </Card>
      <Card labelledBy="paper-fills-h">
        <CardHeader>
          <Eyebrow id="paper-fills-h">Lệnh đã khớp</Eyebrow>
          {fills.length > 0 && <ExportLink compact href={withPaperAccount(PAPER_EXPORT_FILLS, account)} title="Tải lệnh đã khớp kèm phí, thuế, dạng CSV" />}
        </CardHeader>
        {fills.length === 0 ? <p className="m-0 text-sm text-muted">Chưa có lệnh khớp.</p> : (
          <div className="relative overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-sm">
              <thead>
                <tr className="text-left text-xs text-muted">
                  <th className="py-2 pr-3 font-medium">Giờ khớp</th>
                  <th className="py-2 pr-3 font-medium">Mã</th>
                  <th className="py-2 pr-3 text-right font-medium">KL</th>
                  <th className="py-2 pr-3 text-right font-medium">Giá</th>
                  <th className="py-2 pr-3 text-right font-medium">Phí + thuế</th>
                  <th className="py-2 font-medium">Về khả dụng</th>
                </tr>
              </thead>
              <tbody>
                {fills.map((f) => (
                  <tr key={f.id} className="border-t border-line">
                    <td className="py-2 pr-3 text-muted">{fmtDateTime(f.filled_at)}</td>
                    <td className={cx("py-2 pr-3 font-semibold", f.side === "buy" ? "text-pos" : "text-neg")}>{SIDE[f.side]} {f.symbol}</td>
                    <td className="py-2 pr-3 text-right font-mono tabular-nums">{fmtInt(f.quantity)}</td>
                    <td className="py-2 pr-3 text-right font-mono tabular-nums">{fmtPrice(f.price)}</td>
                    <td className="py-2 pr-3 text-right font-mono tabular-nums">{fmtVnd(f.fee + f.tax)}</td>
                    <td className="py-2 text-muted">{fmtDateTime(f.available_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <Card labelledBy="paper-ledger-h">
        <Eyebrow id="paper-ledger-h">Sổ cái tiền</Eyebrow>
        <div className="relative overflow-x-auto">
          <table className="w-full min-w-[480px] border-collapse text-sm">
            <thead>
              <tr className="text-left text-xs text-muted">
                <th className="py-2 pr-3 font-medium">Lúc</th>
                <th className="py-2 pr-3 font-medium">Khoản</th>
                <th className="py-2 text-right font-medium">Số tiền</th>
              </tr>
            </thead>
            <tbody>
              {ledger.map((r, i) => (
                <tr key={`${r.at}-${i}`} className="border-t border-line">
                  <td className="py-2 pr-3 text-muted">{fmtDateTime(r.at)}</td>
                  <td className="py-2 pr-3">{LEDGER[r.kind] ?? r.kind}</td>
                  <td className={cx("py-2 text-right font-mono tabular-nums", tone(r.amount))}>{fmtVnd(r.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </main>
  );
}
