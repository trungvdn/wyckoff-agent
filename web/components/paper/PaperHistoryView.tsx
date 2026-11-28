"use client";

// Tab Lịch sử của Đầu tư giả lập (#85): sổ cái tiền, lệnh đã khớp, lãi lỗ đã chốt của tài khoản ảo hiện tại.
// Component phía trình duyệt: đọc tài khoản đang chọn (`usePaperAccount`) cho link xuất CSV.
import { useEffect, useState } from "react";
import { ExportLink } from "@/components/forward/ForwardTestView";
import { Card, CardHeader, Eyebrow, cx } from "@/components/ui/Card";
import { PAPER_EXPORT_FILLS, getPaperHistory, withPaperAccount } from "@/lib/api";
import { fmtBoardPrice, fmtDate, fmtDateTime, fmtInt, fmtMoney, fmtPnl, fmtRate } from "@/lib/format";
import { HelpTip } from "@/components/ui/HelpTip";
import { rememberPaperTab } from "@/lib/paperTabCache";
import type { PaperHistory, PaperLedgerRow } from "@/lib/types";
import { GLOSSARY, Term } from "./glossary";
import { LEDGER, SIDE, pnlTone } from "./labels";
import { usePaperAccount } from "./PaperAccount";
import { usePaperTabActivated } from "./PaperTabShell";

const tone = pnlTone;
/** Thẻ Lãi lỗ đã chốt: bằng 0 thì màu chữ thường (chưa chốt gì), khác 0 mới xanh / đỏ. */
const realizedTone = (x: number) => (x === 0 ? "text-fg" : pnlTone(x));

/** Cột Chi tiết của Sổ cái tiền: giao dịch của mã nào, từ số API trả về (không tính lại). */
function ledgerDetail(r: PaperLedgerRow, ratePct: number): string {
  switch (r.kind) {
    case "capital": return "Cấp vốn khởi tạo";
    case "buy":
    case "sell":
      return r.symbol && r.quantity != null && r.price != null
        ? `${SIDE[r.kind]} ${fmtInt(r.quantity)} ${r.symbol} @ ${fmtBoardPrice(r.price)}` : "—";
    case "fee": return r.symbol ? `Phí giao dịch ${r.symbol}` : "Phí giao dịch";
    case "tax": return r.symbol ? `Thuế bán ${r.symbol}` : "Thuế bán";
    case "rights": return r.symbol ? `Bù giá điều chỉnh quyền ${r.symbol}` : "Bù giá điều chỉnh quyền";
    case "margin_draw": return r.symbol ? `Giải ngân Margin cho lệnh mua ${r.symbol}` : "Giải ngân Margin trả lãi vay";
    case "margin_repay":
      // Tiền bán trả nợ của chính mã trước; còn dư thì trả nợ chung (vay trả lãi) và nợ của mã khác
      if (!r.symbol) return "Trả nợ gốc Margin";
      if (r.margin_symbol === r.symbol) return `Trả nợ gốc Margin của ${r.symbol} từ tiền bán`;
      return r.margin_symbol
        ? `Trả nợ gốc Margin của ${r.margin_symbol} từ tiền bán ${r.symbol}`
        : `Trả nợ gốc Margin (nợ chung) từ tiền bán ${r.symbol}`;
    case "margin_interest": return `Lãi vay Margin (${fmtRate(ratePct)}/năm) ngày ${fmtDate(r.at)}`;
    default: return "—";
  }
}

export function PaperHistoryView({ data }: { data: PaperHistory }) {
  const account = usePaperAccount();
  // Tab giữ sống (PaperTabShell): quay lại tab hoặc đổi tài khoản thì tải lại; lần đầu dùng số server gửi
  const [view, setView] = useState({ d: data, account });
  const d = view.d;
  const [tick, setTick] = useState(0);
  usePaperTabActivated("history", () => setTick((t) => t + 1));
  useEffect(() => {
    if (tick === 0 && view.account === account) return;
    let alive = true;
    getPaperHistory(account).then((next) => { if (alive) setView({ d: next, account }); }).catch(() => undefined);
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick, account]);
  // Bản cho loading.tsx khi quay lại tab (lib/paperTabCache.ts)
  useEffect(() => { rememberPaperTab("history", account, d); }, [account, d]);
  const ledger = [...d.ledger].reverse();
  const fills = [...d.fills].reverse();
  return (
    <main className="flex flex-col gap-4 sm:gap-5">
      <Card labelledBy="paper-realized-h">
        <span className="flex items-center gap-1"><Eyebrow id="paper-realized-h">Lãi lỗ đã chốt</Eyebrow><Term k="realized" /></span>
        <p className={cx("m-0 font-mono text-xl font-semibold tabular-nums", realizedTone(d.realized_total))}>{fmtPnl(d.realized_total, d.realized_total_pct)}</p>
        {d.realized.length > 0 && (
          <ul className="m-0 flex list-none flex-wrap gap-x-5 gap-y-1 p-0 text-sm">
            {d.realized.map((r) => (
              <li key={r.symbol}>{r.symbol} <span className={cx("font-mono tabular-nums", tone(r.realized_vnd))}>{fmtPnl(r.realized_vnd, r.realized_pct)}</span></li>
            ))}
          </ul>
        )}
        <p className="m-0 text-xs text-muted">Sau phí mua, phí bán và thuế bán, tính trên giá vốn bình quân. Tài khoản mở ngày {fmtDate(d.account.created)}.</p>
      </Card>
      <ReasonCard data={d} />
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
                  <th className="py-2 pr-8 text-right font-medium"><span className="inline-flex items-center gap-1">Phí + thuế <Term k="feeTax" /></span></th>
                  <th className="py-2 font-medium">Về khả dụng</th>
                </tr>
              </thead>
              <tbody>
                {fills.map((f) => (
                  <tr key={f.id} className="border-t border-line">
                    <td className="py-2 pr-3 text-muted">{fmtDateTime(f.filled_at)}</td>
                    <td className={cx("py-2 pr-3 font-semibold", f.side === "buy" ? "text-pos" : "text-neg")}>{SIDE[f.side]} {f.symbol}</td>
                    <td className="py-2 pr-3 text-right font-mono tabular-nums">{fmtInt(f.quantity)}</td>
                    <td className="py-2 pr-3 text-right font-mono tabular-nums">{fmtBoardPrice(f.price)}</td>
                    <td className="py-2 pr-8 text-right font-mono tabular-nums">{fmtMoney(f.fee + f.tax)}</td>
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
          <table className="w-full min-w-[560px] border-collapse text-sm">
            <thead>
              <tr className="text-left text-xs text-muted">
                <th className="py-2 pr-3 font-medium">Lúc</th>
                <th className="py-2 pr-3 font-medium">Khoản</th>
                <th className="py-2 pr-3 font-medium">Chi tiết</th>
                <th className="py-2 text-right font-medium">Số tiền</th>
              </tr>
            </thead>
            <tbody>
              {ledger.map((r, i) => (
                <tr key={`${r.at}-${i}`} className="border-t border-line">
                  <td className="py-2 pr-3 text-muted">{fmtDateTime(r.at)}</td>
                  <td className="py-2 pr-3">{LEDGER[r.kind] ?? r.kind}</td>
                  <td className={cx("py-2 pr-3", r.kind === "buy" || r.kind === "sell" ? "font-mono text-[13px] text-fg-2 tabular-nums" : "text-muted")}>{ledgerDetail(r, d.margin_rate_pct)}</td>
                  <td className={cx("py-2 text-right font-mono tabular-nums", tone(r.amount))}>{fmtMoney(r.amount, true)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </main>
  );
}

/** Lãi lỗ đã chốt theo lý do của lệnh mua (khớp FIFO ở server). Chỉ mô tả kết quả của chính người dùng. */
function ReasonCard({ data: d }: { data: PaperHistory }) {
  const r = d.reasons;
  const closed = r.rows.reduce((n, x) => n + x.closed, 0);
  return (
    <Card labelledBy="paper-reasons-h">
      {/* Cách tính (FIFO) ở tooltip của (?) cạnh tiêu đề thay cho đoạn chữ dưới bảng */}
      <span className="flex items-center gap-1">
        <Eyebrow id="paper-reasons-h">Kết quả theo lý do vào lệnh</Eyebrow>
        <HelpTip term="Kết quả theo lý do vào lệnh">
          {GLOSSARY.reason[1]}{" "}
          Phần bán được tính vào lệnh mua cũ nhất trước (FIFO), có phí và thuế, nên tổng
          {r.rows.length > 0 ? ` ${fmtPnl(r.realized_total, r.realized_total_pct)}` : ""} có thể lệch nhẹ so với lãi lỗ đã
          chốt theo giá vốn bình quân ở thẻ trên.
        </HelpTip>
      </span>
      {r.rows.length === 0 ? (
        <p className="m-0 text-sm text-muted">Chưa có lệnh mua khớp. Chọn lý do vào lệnh ở khung Đặt lệnh để xem lại tại đây.</p>
      ) : (
        <div className="relative overflow-x-auto">
          <table className="w-full min-w-[560px] border-collapse text-sm">
            <thead>
              <tr className="text-left text-xs text-muted">
                <th className="py-2 pr-3 font-medium">Lý do</th>
                <th className="py-2 pr-3 text-right font-medium">Lệnh mua</th>
                <th className="py-2 pr-3 text-right font-medium">Đã bán (một phần hoặc hết)</th>
                <th className="py-2 pr-3 text-right font-medium">Lãi lỗ đã chốt</th>
                <th className="py-2 text-right font-medium">Có lãi</th>
              </tr>
            </thead>
            <tbody>
              {r.rows.map((x) => (
                <tr key={x.tag} className="border-t border-line">
                  <td className={cx("py-2 pr-3", x.tag === "none" && "text-muted")}>{x.label}</td>
                  <td className="py-2 pr-3 text-right font-mono tabular-nums">{fmtInt(x.orders)}</td>
                  <td className="py-2 pr-3 text-right font-mono tabular-nums">{fmtInt(x.closed)}</td>
                  <td className={cx("py-2 pr-3 text-right font-mono tabular-nums", x.closed ? tone(x.realized_vnd) : "text-muted")}>
                    {x.closed ? fmtPnl(x.realized_vnd, x.realized_pct) : "—"}
                  </td>
                  <td className="py-2 text-right font-mono tabular-nums text-muted">{x.closed ? `${fmtInt(x.wins)}/${fmtInt(x.closed)}` : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {r.rows.length > 0 && closed < r.min_closed && (
        <p className="m-0 text-xs text-muted">
          Mới có {fmtInt(closed)} lệnh mua đã bán, ít hơn {fmtInt(r.min_closed)} lệnh thì chưa đủ để kết luận.
        </p>
      )}
    </Card>
  );
}
