"use client";

// Tab Lịch sử của Đầu tư giả lập (#85): sổ cái tiền, lệnh đã khớp, lãi lỗ đã chốt của tài khoản ảo hiện tại.
// Component phía trình duyệt: đọc tài khoản đang chọn (`usePaperAccount`) cho link xuất CSV.
import { useEffect, useState, type ReactNode } from "react";
import { vnToday } from "@/lib/today";
import { ExportLink } from "@/components/forward/ForwardTestView";
import { Card, CardHeader, Eyebrow, cx } from "@/components/ui/Card";
import { PAPER_EXPORT_FILLS, getPaperHistory, withPaperAccount } from "@/lib/api";
import { fmtBoardPrice, fmtDate, fmtDateTime, fmtInt, fmtMoney, fmtPct2, fmtPnl, fmtRate } from "@/lib/format";
import { HelpTip } from "@/components/ui/HelpTip";
import { rememberPaperTab } from "@/lib/paperTabCache";
import type { PaperFill, PaperHistory, PaperLedgerRow } from "@/lib/types";
import { GLOSSARY, Term } from "./glossary";
import { LEDGER, SIDE, pnlTone } from "./labels";
import { usePaperAccount } from "./PaperAccount";
import { usePaperTabActivated } from "./PaperTabShell";
import { SideBadge } from "./ui/Badges";
import { DetailList, Drawer } from "./ui/Drawer";
import { EmptyState } from "./ui/EmptyState";
import { FIELD, Segmented } from "./ui/Filters";
import { KpiCard, KpiGrid } from "./ui/Kpi";
import { T_HEAD, T_TABLE, T_WRAP, TD, TD_MUTED, TD_NUM, TH, TH_NUM, TR, TR_CLICK } from "./ui/table";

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

type DateRange = { from: string; to: string };

const FILTER_FIELD = FIELD;

/** "2026-12-03" -> "2026-11-03"; ngày không có ở tháng trước thì lấy ngày cuối tháng ("2026-03-31" -> "2026-02-28"). */
function monthBefore(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  const py = m === 1 ? y - 1 : y;
  const pm = m === 1 ? 12 : m - 1;
  const last = new Date(Date.UTC(py, pm, 0)).getUTCDate();
  return `${py}-${String(pm).padStart(2, "0")}-${String(Math.min(d, last)).padStart(2, "0")}`;
}

/** Mặc định 1 tháng gần nhất theo giờ Việt Nam. */
function defaultRange(): DateRange {
  const to = vnToday();
  return { from: monthBefore(to), to };
}

/** Giờ API là giờ Việt Nam ("2026-12-03T10:15:00"), so theo phần ngày; ô trống là không giới hạn đầu đó. */
function inRange(at: string, r: DateRange): boolean {
  const day = at.slice(0, 10);
  return (!r.from || day >= r.from) && (!r.to || day <= r.to);
}

/** Hàng lọc Từ ngày – Đến ngày (kèm ô lọc khác nếu có) và nút về 1 tháng gần nhất. */
function FilterBar({ range, onRange, idPrefix, children }: {
  range: DateRange; onRange: (r: DateRange) => void; idPrefix: string; children?: ReactNode;
}) {
  const def = defaultRange();
  const isDefault = range.from === def.from && range.to === def.to;
  return (
    <div className="flex flex-wrap items-end gap-x-3 gap-y-2">
      <label htmlFor={`${idPrefix}-from`} className="flex flex-col gap-1 text-xs text-muted">
        Từ ngày
        <input id={`${idPrefix}-from`} type="date" value={range.from} max={range.to || undefined}
          onChange={(e) => onRange({ ...range, from: e.target.value })} className={FILTER_FIELD} />
      </label>
      <label htmlFor={`${idPrefix}-to`} className="flex flex-col gap-1 text-xs text-muted">
        Đến ngày
        <input id={`${idPrefix}-to`} type="date" value={range.to} min={range.from || undefined}
          onChange={(e) => onRange({ ...range, to: e.target.value })} className={FILTER_FIELD} />
      </label>
      {children}
      <button type="button" disabled={isDefault} onClick={() => onRange(def)}
        className="h-9 rounded-lg px-2 text-sm text-muted hover:text-fg disabled:invisible">
        1 tháng gần nhất
      </button>
    </div>
  );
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
  // Lọc theo ngày (mặc định 1 tháng gần nhất), theo mã và chiều, trên dữ liệu API đã trả về; chuỗi giờ là giờ Việt Nam
  const [fillRange, setFillRange] = useState(defaultRange);
  const [fillSymbol, setFillSymbol] = useState("");
  const [fillSide, setFillSide] = useState<"all" | "buy" | "sell">("all");
  const [ledgerRange, setLedgerRange] = useState(defaultRange);
  const [detail, setDetail] = useState<PaperFill | null>(null);
  const fillSymbols = [...new Set(d.fills.map((f) => f.symbol))].sort();
  const allFills = [...d.fills].reverse();
  const fills = allFills.filter((f) => inRange(f.filled_at, fillRange) && (!fillSymbol || f.symbol === fillSymbol)
    && (fillSide === "all" || f.side === fillSide));
  const allLedger = [...d.ledger].reverse();
  const ledger = allLedger.filter((r) => inRange(r.at, ledgerRange));
  // Số đếm cho thẻ thống kê (đếm dòng API trả, không tính tiền)
  const buys = d.fills.filter((f) => f.side === "buy").length;
  const closed = d.reasons.rows.reduce((n, x) => n + x.closed, 0);
  const wins = d.reasons.rows.reduce((n, x) => n + x.wins, 0);
  return (
    <main className="flex flex-col gap-4 sm:gap-5">
      <KpiGrid label="Thống kê giao dịch">
        <KpiCard label={<>Lãi lỗ đã chốt <Term k="realized" /></>} value={fmtPnl(d.realized_total)} tone={realizedTone(d.realized_total)}
          sub={d.realized_total_pct == null ? "Chưa bán mã nào" : `${fmtPct2(d.realized_total_pct)} trên giá vốn đã bán`}
          subTone={d.realized_total_pct == null ? undefined : realizedTone(d.realized_total)} />
        <KpiCard label="Lần khớp" value={fmtInt(d.fills.length)} sub={`${fmtInt(buys)} mua · ${fmtInt(d.fills.length - buys)} bán`} />
        <KpiCard label="Mã đã giao dịch" value={fmtInt(fillSymbols.length)} sub={`${fmtInt(d.realized.length)} mã đã bán`} />
        <KpiCard label="Lệnh mua đã bán có lãi" value={closed ? `${fmtInt(wins)}/${fmtInt(closed)}` : "—"}
          sub={closed ? "Tính theo FIFO, sau phí, thuế" : "Chưa có lệnh mua đã bán"} />
      </KpiGrid>
      <Card labelledBy="paper-realized-h">
        <CardHeader>
          <span className="flex items-center gap-1"><Eyebrow id="paper-realized-h">Lãi lỗ đã chốt</Eyebrow><Term k="realized" /></span>
          <span className={cx("font-mono text-lg font-semibold tabular-nums", realizedTone(d.realized_total))}>{fmtPnl(d.realized_total, d.realized_total_pct)}</span>
        </CardHeader>
        {d.realized.length > 0 && (
          <ul className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-2 p-0 text-sm">
            {d.realized.map((r) => (
              <li key={r.symbol} className="flex items-baseline justify-between gap-3 rounded-lg border border-line bg-sunken/50 px-3 py-2">
                <span className="font-mono font-semibold">{r.symbol}</span>
                <span className={cx("font-mono text-[13px] tabular-nums", realizedTone(r.realized_vnd))}>{fmtPnl(r.realized_vnd, r.realized_pct)}</span>
              </li>
            ))}
          </ul>
        )}
        <p className="m-0 text-xs text-muted">Sau phí mua, phí bán và thuế bán, tính trên giá vốn bình quân. Tài khoản mở ngày {fmtDate(d.account.created)}.</p>
      </Card>
      <ReasonCard data={d} />
      <Card labelledBy="paper-fills-h">
        <CardHeader>
          <Eyebrow id="paper-fills-h">Lệnh đã khớp</Eyebrow>
          {allFills.length > 0 && <ExportLink compact href={withPaperAccount(PAPER_EXPORT_FILLS, account)} title="Tải mọi lệnh đã khớp kèm phí, thuế, dạng CSV" />}
        </CardHeader>
        {allFills.length > 0 && (
          <FilterBar range={fillRange} onRange={setFillRange} idPrefix="paper-fills">
            <label className="flex flex-col gap-1 text-xs text-muted">
              Mã
              <select value={fillSymbol} onChange={(e) => setFillSymbol(e.target.value)} className={cx(FILTER_FIELD, "font-mono")}>
                <option value="">Tất cả mã</option>
                {fillSymbols.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </label>
            <span className="flex flex-col gap-1 text-xs text-muted">
              Chiều
              <Segmented label="Lọc theo chiều lệnh" value={fillSide} onChange={setFillSide} options={[
                { id: "all", label: "Tất cả" }, { id: "buy", label: "Mua" }, { id: "sell", label: "Bán" },
              ]} />
            </span>
          </FilterBar>
        )}
        {fills.length === 0 ? (
          allFills.length === 0
            ? <EmptyState title="Chưa có lệnh khớp" text="Lệnh khớp sau phiên (khoảng 15:10) hoặc trong phiên sẽ hiện ở đây kèm phí, thuế." />
            : <EmptyState compact title="Không có lệnh khớp trong khoảng đã chọn" text="Đổi khoảng ngày, mã hoặc chiều lệnh." />
        ) : (
          <div className={T_WRAP}>
            <table className={cx(T_TABLE, "min-w-[760px]")}>
              <caption className="sr-only">Lệnh đã khớp, bấm một dòng để xem chi tiết</caption>
              <thead>
                <tr className={T_HEAD}>
                  <th className={TH}>Giờ khớp</th>
                  <th className={TH}>Mã</th>
                  <th className={TH}>Chiều</th>
                  <th className={TH_NUM}>KL</th>
                  <th className={TH_NUM}>Giá</th>
                  <th className={TH_NUM}>Giá trị</th>
                  <th className={TH_NUM}><span className="inline-flex items-center gap-1">Phí + thuế <Term k="feeTax" /></span></th>
                  <th className={TH}>Về khả dụng</th>
                </tr>
              </thead>
              <tbody>
                {fills.map((f) => (
                  <tr key={f.id} tabIndex={0} className={TR_CLICK} aria-label={`Lần khớp ${SIDE[f.side]} ${f.symbol}, mở chi tiết`}
                    onClick={() => setDetail(f)}
                    onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setDetail(f); } }}>
                    <td className={cx(TD_MUTED, "font-mono text-[13px] tabular-nums")}>{fmtDateTime(f.filled_at)}</td>
                    <td className={cx(TD, "font-mono font-semibold")}>{f.symbol}</td>
                    <td className={TD}><SideBadge side={f.side} /></td>
                    <td className={TD_NUM}>{fmtInt(f.quantity)}</td>
                    <td className={TD_NUM}>{fmtBoardPrice(f.price)}</td>
                    <td className={TD_NUM}>{fmtMoney(f.value)}</td>
                    <td className={cx(TD_NUM, "text-fg-2")}>{fmtMoney(f.fee + f.tax)}</td>
                    <td className={cx(TD_MUTED, "font-mono text-[13px] tabular-nums")}>{fmtDateTime(f.available_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <Card labelledBy="paper-ledger-h">
        <Eyebrow id="paper-ledger-h">Sổ cái tiền</Eyebrow>
        <FilterBar range={ledgerRange} onRange={setLedgerRange} idPrefix="paper-ledger" />
        {ledger.length === 0 ? <EmptyState compact title="Không có khoản nào trong khoảng đã chọn" /> : (
        <div className={T_WRAP}>
          <table className={cx(T_TABLE, "min-w-[600px]")}>
            <thead>
              <tr className={T_HEAD}>
                <th className={TH}>Lúc</th>
                <th className={TH}>Khoản</th>
                <th className={TH}>Chi tiết</th>
                <th className={TH_NUM}>Số tiền</th>
              </tr>
            </thead>
            <tbody>
              {ledger.map((r, i) => (
                <tr key={`${r.at}-${i}`} className={cx(TR, "hover:bg-raised/40")}>
                  <td className={cx(TD_MUTED, "font-mono text-[13px] tabular-nums")}>{fmtDateTime(r.at)}</td>
                  <td className={TD}>{LEDGER[r.kind] ?? r.kind}</td>
                  <td className={cx(TD, r.kind === "buy" || r.kind === "sell" ? "font-mono text-[13px] text-fg-2 tabular-nums" : "text-muted")}>{ledgerDetail(r, d.margin_rate_pct)}</td>
                  <td className={cx(TD_NUM, tone(r.amount))}>{fmtMoney(r.amount, true)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        )}
      </Card>
      <Drawer open={detail != null} onClose={() => setDetail(null)}
        title={detail ? `Lần khớp ${SIDE[detail.side]} ${detail.symbol}` : ""}
        subtitle={detail && <span className="inline-flex items-center gap-2"><SideBadge side={detail.side} /> Lệnh #{detail.order_id}</span>}>
        {detail && (
          <>
            <DetailList title="Khớp lệnh" rows={[
              { label: "Giờ khớp", value: fmtDateTime(detail.filled_at) },
              { label: "Phiên", value: fmtDate(detail.session_date) },
              { label: "Khối lượng", value: fmtInt(detail.quantity) },
              { label: "Giá khớp", value: fmtBoardPrice(detail.price) },
            ]} />
            <DetailList title="Tiền" rows={[
              { label: "Giá trị khớp", value: fmtMoney(detail.value) },
              { label: "Phí giao dịch", value: fmtMoney(detail.fee) },
              ...(detail.side === "sell" ? [{ label: "Thuế bán", value: fmtMoney(detail.tax) }] : []),
            ]} />
            <DetailList title="Thanh toán" rows={[
              { label: detail.side === "buy" ? "Cổ phiếu về khả dụng" : "Tiền bán về khả dụng", value: fmtDateTime(detail.available_at) },
            ]} />
            <p className="m-0 text-xs text-muted">
              {detail.side === "buy"
                ? "Phí mua cộng vào giá vốn. Cổ phiếu mua về tài khoản ngày T+2."
                : "Phí bán và thuế bán trừ vào tiền nhận về. Tiền bán dùng mua ngay được, về khả dụng để rút ngày T+2."}
            </p>
          </>
        )}
      </Drawer>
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
        <div className={T_WRAP}>
          <table className={cx(T_TABLE, "min-w-[560px]")}>
            <thead>
              <tr className={T_HEAD}>
                <th className="py-2 pr-3 font-medium">Lý do</th>
                <th className="py-2 pr-3 text-right font-medium">Lệnh mua</th>
                <th className="py-2 pr-3 text-right font-medium">Đã bán (một phần hoặc hết)</th>
                <th className="py-2 pr-3 text-right font-medium">Lãi lỗ đã chốt</th>
                <th className="py-2 text-right font-medium">Có lãi</th>
              </tr>
            </thead>
            <tbody>
              {r.rows.map((x) => (
                <tr key={x.tag} className={TR}>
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
