"use client";

// Tab Tổng quan của Đầu tư giả lập (#85): thẻ tài sản, danh mục, biểu đồ của mã đang chọn, form lệnh, lệnh trong ngày.
// Mọi con số do server tính (/api/paper); bấm một dòng danh mục hay lệnh thì đổi mã của biểu đồ và form.
import { Fragment, useCallback, useEffect, useState } from "react";
import { LiveQuote } from "@/components/dashboard/LiveQuote";
import { Modal, errMessage } from "@/components/portfolio/OrderTicket";
import { RuleBadges } from "@/components/portfolio/RulesPanel";
import { Button } from "@/components/ui/Button";
import { SymbolSearch } from "@/components/search/SymbolSearch";
import { Card, CardHeader, Eyebrow, cx } from "@/components/ui/Card";
import { cancelPaperOrder, getPaper, getPaperChart, resetPaper } from "@/lib/api";
import { fmtBoardPrice, fmtDate, fmtInt, fmtMoney, fmtPnl, fmtTime } from "@/lib/format";
import { useRealtime } from "@/lib/useRealtime";
import type { PaperChartData, PaperOrder, PaperOverview } from "@/lib/types";
import { Term } from "./glossary";
import { PRICE_STATE_CLS, SIDE, STATUS_CLS, pctOf, pnlTone as tone, sessionNote, statusText } from "./labels";
import { usePaperAccount } from "./PaperAccount";
import { ModifyOrderDialog } from "./ModifyOrder";
import { PaperChart } from "./PaperChart";
import { PaperTradeCard } from "./PaperDepth";
import { PaperTicket } from "./PaperTicket";
import { useLiveFills } from "./useLiveFills";

const DEFAULT_SYMBOL = "HPG";

function Stat({ label, value, sub, tone, subTone, help, className }: {
  label: string; value: string; sub?: string; tone?: string; subTone?: string; help?: React.ReactNode; className?: string;
}) {
  return (
    <Card className={cx("gap-1", className)}>
      <span className="flex items-center gap-1 text-xs text-muted">{label}{help}</span>
      <span className={cx("font-mono text-base font-semibold tabular-nums whitespace-nowrap sm:text-xl", tone ?? "text-fg")}>{value}</span>
      {sub && <span className={cx("text-xs", subTone ?? "text-muted")}>{sub}</span>}
    </Card>
  );
}

/** Chi tiết khớp của một lệnh: giá khớp bình quân, giá trị, phí, thuế, tiền thật trả hoặc nhận (giải thích giá vốn). */
function FillDetail({ o }: { o: PaperOrder }) {
  const value = o.fill_value ?? 0;
  const fee = o.fill_fee ?? 0;
  const tax = o.fill_tax ?? 0;
  const buy = o.side === "buy";
  const total = buy ? value + fee : value - fee - tax;
  const row = (label: string, v: string, strong = false) => (
    <div className="flex justify-between gap-3 sm:flex-col sm:justify-start sm:gap-0.5">
      <dt className="text-muted">{label}</dt>
      <dd className={cx("m-0 font-mono tabular-nums", strong ? "font-semibold text-fg" : "text-fg-2")}>{v}</dd>
    </div>
  );
  return (
    <div className="flex flex-col gap-1.5 text-xs">
      <dl className="m-0 grid gap-x-6 gap-y-1 sm:grid-cols-[repeat(auto-fit,minmax(120px,max-content))]">
        {row("Giá khớp bình quân", fmtBoardPrice(o.avg_fill_price))}
        {row(`Giá trị khớp (${fmtInt(o.filled)} cp)`, fmtMoney(value))}
        {row("Phí giao dịch", fmtMoney(fee))}
        {!buy && row("Thuế bán", fmtMoney(tax))}
        {row(buy ? "Tổng tiền đã trả" : "Tiền nhận về", fmtMoney(total), true)}
        {buy && row("Giá vốn mỗi cổ phiếu", fmtBoardPrice(total / o.filled / 1000), true)}
      </dl>
      <p className="m-0 text-muted">
        {buy
          ? "Phí mua cộng vào giá vốn, nên giá vốn trong Danh mục cao hơn giá khớp."
          : "Phí bán và thuế bán trừ vào tiền nhận về, về tài khoản ngày T+2."}
      </p>
    </div>
  );
}

export function OrderRows({ orders, onPick, onCancel, onModified, account, busy }: {
  orders: PaperOrder[];
  onPick?: (s: string) => void;
  onCancel: (o: PaperOrder) => void;
  /** Sau khi sửa lệnh: tải lại danh sách */
  onModified: () => void;
  account?: string | null;
  busy: number | null;
}) {
  const [editing, setEditing] = useState<PaperOrder | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const toggle = (o: PaperOrder) => setOpen((x) => (x === o.id ? null : o.id));
  if (orders.length === 0) return <p className="m-0 text-sm text-muted">Chưa có lệnh.</p>;
  return (
    <div className="relative overflow-x-auto">
      {editing && (
        <ModifyOrderDialog order={editing} account={account} onClose={() => setEditing(null)}
          onDone={() => { setEditing(null); onModified(); }} />
      )}
      <table className="w-full min-w-[640px] border-collapse text-sm">
        <thead>
          <tr className="text-left text-xs text-muted">
            <th className="py-2 pr-3 font-medium">Mã</th>
            <th className="py-2 pr-3 font-medium">Lệnh</th>
            <th className="py-2 pr-3 text-right font-medium">Giá</th>
            <th className="py-2 pr-3 text-right font-medium">KL / khớp</th>
            <th className="py-2 pr-3 font-medium">Phiên</th>
            <th className="py-2 pr-3 font-medium">Trạng thái</th>
            <th className="py-2 font-medium"><span className="sr-only">Thao tác</span></th>
          </tr>
        </thead>
        <tbody>
          {orders.map((o) => (
            <Fragment key={o.id}>
            <tr className={cx("border-t border-line", o.filled > 0 && "cursor-pointer hover:bg-raised")}
              onClick={(e) => { if (o.filled > 0 && !(e.target as HTMLElement).closest("button")) toggle(o); }}>
              <td className="py-2 pr-3 font-semibold">
                {onPick ? <button type="button" className="cursor-pointer text-fg hover:text-pos" onClick={() => onPick(o.symbol)}>{o.symbol}</button> : o.symbol}
              </td>
              <td className={cx("py-2 pr-3", o.side === "buy" ? "text-pos" : "text-neg")}>
                {SIDE[o.side]} {o.kind}
                {o.tag_label && <span className="block text-xs text-muted">{o.tag_label}</span>}
              </td>
              <td className="py-2 pr-3 text-right font-mono tabular-nums">{o.price == null ? o.kind : fmtBoardPrice(o.price)}</td>
              <td className="py-2 pr-3 text-right font-mono tabular-nums">{fmtInt(o.quantity)} / {fmtInt(o.filled)}</td>
              <td className="py-2 pr-3 text-muted">{fmtDate(o.session_date)} <span className="text-faint">đặt {fmtTime(o.placed_at).slice(0, 5)}</span></td>
              <td className={cx("py-2 pr-3", STATUS_CLS[o.status])}>
                {o.filled > 0 ? (
                  <button type="button" aria-expanded={open === o.id} aria-controls={`paper-fill-${o.id}`} onClick={() => toggle(o)}
                    className="inline-flex cursor-pointer items-center gap-1 text-left hover:underline">
                    {statusText(o)} <span aria-hidden="true" className="text-xs text-muted">{open === o.id ? "▴" : "▾"}</span>
                    <span className="sr-only">, xem phí và thuế</span>
                  </button>
                ) : statusText(o)}
                {o.replaces != null && <span className="block text-xs text-muted">Sửa từ lệnh #{o.replaces}</span>}
              </td>
              <td className="py-2 text-right whitespace-nowrap">
                {o.status === "pending" && !o.canceled_at && (
                  <span className="inline-flex gap-1">
                    {o.kind === "LO" && (
                      <Button variant="ghost" className="h-9 px-3 text-xs" disabled={busy === o.id} onClick={() => setEditing(o)}
                        aria-label={`Sửa lệnh ${SIDE[o.side].toLowerCase()} ${o.symbol} #${o.id}`}>Sửa</Button>
                    )}
                    <Button variant="ghost" className="h-9 px-3 text-xs" disabled={busy === o.id} onClick={() => onCancel(o)}>Hủy</Button>
                  </span>
                )}
              </td>
            </tr>
            {open === o.id && o.filled > 0 && (
              <tr id={`paper-fill-${o.id}`} className="bg-sunken">
                <td colSpan={7} className="px-3 py-2"><FillDetail o={o} /></td>
              </tr>
            )}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function PaperOverviewView({ initial }: { initial: PaperOverview }) {
  const account = usePaperAccount();
  const [data, setData] = useState(initial);
  const [symbol, setSymbol] = useState(initial.positions[0]?.symbol ?? initial.orders[0]?.symbol ?? DEFAULT_SYMBOL);
  const [pick, setPick] = useState<{ price: number; n: number } | null>(null);   // giá bấm ở khung Bước giá (#89)
  const [loaded, setLoaded] = useState<{ symbol: string; chart: PaperChartData | null; error: string | null } | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [resetting, setResetting] = useState(false);
  const [tick, setTick] = useState(0);
  const realtime = useRealtime(symbol, "1D");   // dòng giá trực tiếp (#89), chỉ admin trên máy chủ đã bật

  const reload = useCallback(() => {
    getPaper(undefined, account).then(setData).catch((err: unknown) => setError(errMessage(err, "Không tải lại được tài khoản.").message));
    setTick((t) => t + 1);
  }, [account]);
  // Khớp trong phiên (#85 giai đoạn 2): hỏi lại mỗi 3 giây khi còn lệnh chờ; có lệnh khớp thêm thì vẽ lại dấu khớp
  const applyLive = useCallback((next: PaperOverview, filled: boolean) => {
    setData(next);
    if (filled) setTick((t) => t + 1);
  }, []);
  const notices = useLiveFills(data, applyLive, account);

  useEffect(() => {
    const ctrl = new AbortController();
    getPaperChart(symbol, ctrl.signal, account).then((c) => setLoaded({ symbol, chart: c, error: null })).catch((err: unknown) => {
      if (err instanceof Error && err.name === "AbortError") return;
      setLoaded({ symbol, chart: null, error: errMessage(err, "Không tải được biểu đồ.").message });
    });
    return () => ctrl.abort();
  }, [symbol, tick, account]);
  const chart = loaded?.symbol === symbol ? loaded.chart : null;
  const chartError = loaded?.symbol === symbol ? loaded.error : null;

  async function cancel(o: PaperOrder) {
    setBusy(o.id);
    setError(null);
    try {
      await cancelPaperOrder(o.id);
      reload();
    } catch (err) {
      setError(errMessage(err, "Không hủy được lệnh.").message);
    } finally {
      setBusy(null);
    }
  }

  async function doReset() {
    setError(null);
    try {
      await resetPaper();
      setResetting(false);
      reload();
    } catch (err) {
      setResetting(false);
      setError(errMessage(err, "Không đặt lại được vốn.").message);
    }
  }

  const d = data;
  return (
    <main className="flex flex-col gap-4 sm:gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="m-0 text-lg font-semibold">{d.contest ? d.contest.name : "Đầu tư giả lập"}</h1>
          <p className="m-0 text-sm text-muted">
            {d.live_matching
              ? "Tiền ảo, lệnh LO khớp ngay trong phiên theo từng lệnh khớp thật từ lúc đặt; ATO, ATC khớp sau phiên."
              : "Tiền ảo, khớp sau phiên theo giá khớp thật từng phút từ lúc đặt lệnh."}{" "}
            Cổ phiếu và tiền bán về lúc {d.config.settle_time} ngày T+{d.config.settle_days}.
          </p>
        </div>
        {!d.contest && <Button variant="ghost" onClick={() => setResetting(true)}>Đặt lại vốn</Button>}
      </div>
      {error && <p role="alert" className="m-0 text-sm text-neg">{error}</p>}
      <div role="status" aria-live="polite" className={cx("flex flex-col gap-1.5", notices.length === 0 && "hidden")}>
        {notices.map((n) => (
          <p key={n.key} className="m-0 rounded-md bg-pos-soft px-3 py-2 text-sm text-pos">{n.text}</p>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3 wide:grid-cols-5">
        <Stat label="Tổng tài sản" value={fmtMoney(d.total)} sub={`Vốn ${fmtMoney(d.capital)}`} />
        <Stat label="Lãi lỗ so với vốn" value={fmtMoney(d.pnl_vnd, true)} sub={pctOf(d.pnl_pct)} tone={tone(d.pnl_vnd)} subTone={tone(d.pnl_vnd)} />
        <Stat label="Lãi lỗ trong phiên" value={fmtMoney(d.day_pnl_vnd, true)} tone={tone(d.day_pnl_vnd)} subTone={tone(d.day_pnl_vnd)}
          sub={d.day_session ? [pctOf(d.day_pnl_pct), sessionNote(d.day_session, d.as_of)].filter(Boolean).join(" · ") : undefined}
          help={<Term k="dayPnl" />} />
        <Stat label="Tiền khả dụng" value={fmtMoney(d.available_cash)} sub={`Phong tỏa ${fmtMoney(d.locked)} · chờ về ${fmtMoney(d.pending_cash)}`} help={<Term k="lock" />} />
        <Stat label="Giá trị cổ phiếu" value={fmtMoney(d.stock_value)} className="max-wide:col-span-2" />
      </div>
      <div className="grid gap-4 sm:gap-5 wide:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex min-w-0 flex-col gap-4 sm:gap-5">
          <Card labelledBy="paper-chart-h">
            <CardHeader className="justify-start">
              <SymbolSearch onSelect={setSymbol} className="sm:w-72" />
              <div className="flex flex-wrap items-baseline gap-x-3.5 gap-y-1">
                <Eyebrow id="paper-chart-h">Biểu đồ {symbol}</Eyebrow>
                {realtime.on && <LiveQuote rt={realtime.data} compact board />}
              </div>
            </CardHeader>
            {chart ? <PaperChart data={chart} realtime={realtime.on ? realtime.data : null} /> : <p className="m-0 text-sm text-muted">{chartError ?? "Đang tải biểu đồ…"}</p>}
          </Card>
          <Card labelledBy="paper-pos-h">
            <CardHeader><Eyebrow id="paper-pos-h">Danh mục</Eyebrow></CardHeader>
            {d.positions.length === 0 ? (
              <p className="m-0 text-sm text-muted">Chưa có cổ phiếu. Đặt lệnh mua ở form bên cạnh.</p>
            ) : (
              <div className="relative overflow-x-auto">
                <table className="w-full min-w-[640px] border-collapse text-sm whitespace-nowrap">
                  <thead>
                    <tr className="text-left text-xs text-muted">
                      <th className="py-2 pr-3 font-medium">Mã</th>
                      <th className="py-2 pr-3 text-right font-medium">KL (khả dụng)</th>
                      <th className="py-2 pr-3 text-right font-medium"><span className="inline-flex items-center gap-1">Giá vốn <Term k="avgCost" /></span></th>
                      <th className="py-2 pr-3 text-right font-medium"><span className="inline-flex items-center gap-1">Giá thị trường <Term k="marketPrice" /></span></th>
                      <th className="py-2 pr-3 text-right font-medium">Giá trị</th>
                      <th className="py-2 pr-3 text-right font-medium">Lãi lỗ</th>
                      <th className="py-2 pr-3 text-right font-medium">Trong phiên</th>
                      <th className="py-2 text-right font-medium"><span className="inline-flex items-center gap-1">Đã chốt <Term k="realized" /></span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.positions.map((p) => (
                      <tr key={p.symbol} className={cx("border-t border-line", p.symbol === symbol && "bg-raised")}>
                        <td className="py-2 pr-3 font-semibold">
                          <span className="flex flex-wrap items-center gap-1.5">
                            <button type="button" className="cursor-pointer text-fg hover:text-pos" onClick={() => setSymbol(p.symbol)}>{p.symbol}</button>
                            {p.exit && <RuleBadges row={{ exit: p.exit }} />}
                          </span>
                        </td>
                        <td className="py-2 pr-3 text-right font-mono tabular-nums">
                          {fmtInt(p.quantity)} <span className="text-muted">({fmtInt(p.available)})</span>
                        </td>
                        <td className="py-2 pr-3 text-right font-mono tabular-nums">{fmtBoardPrice(p.avg_cost)}</td>
                        <td className={cx("py-2 pr-3 text-right font-mono tabular-nums", p.price_state ? PRICE_STATE_CLS[p.price_state] : undefined)}
                          title={p.ref != null ? `Tham chiếu ${fmtBoardPrice(p.ref)}${p.ceiling != null ? ` · trần ${fmtBoardPrice(p.ceiling)} · sàn ${fmtBoardPrice(p.floor)}` : ""}` : undefined}>
                          {p.price_source !== "close" && (
                            <span className="mr-1.5 inline-block size-1.5 rounded-full bg-live align-middle" title={`Giá khớp lúc ${fmtTime(p.price_at)}`}>
                              <span className="sr-only">Giá khớp trong phiên</span>
                            </span>
                          )}
                          {fmtBoardPrice(p.price)}
                        </td>
                        <td className="py-2 pr-3 text-right font-mono tabular-nums">{fmtMoney(p.market_value)}</td>
                        <td className={cx("py-2 pr-3 text-right font-mono tabular-nums whitespace-nowrap", tone(p.unrealized_vnd))}>{fmtPnl(p.unrealized_vnd, p.unrealized_pct)}</td>
                        <td className={cx("py-2 pr-3 text-right font-mono tabular-nums whitespace-nowrap", tone(p.day_pnl_vnd))}
                          title={p.day_session ? `Phiên ${fmtDate(p.day_session)}` : undefined}>{fmtPnl(p.day_pnl_vnd, p.day_pnl_pct)}</td>
                        {/* Đã chốt: chỉ tô màu khi có lãi hoặc lỗ, 0 đ (chưa bán) để màu chữ phụ */}
                        <td className={cx("py-2 text-right font-mono tabular-nums whitespace-nowrap", p.realized_vnd ? tone(p.realized_vnd) : "text-muted")}>{fmtPnl(p.realized_vnd, p.realized_pct)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {d.positions.length > 0 && (
              <p className="m-0 text-xs text-muted">Nhãn Chốt lãi, Chốt lỗ: có quy tắc bán của mã đang đạt. Đặt quy tắc ở form lệnh, chiều Bán; hệ thống không tự bán.</p>
            )}
          </Card>
        </div>
        <div className="flex min-w-0 flex-col gap-4 sm:gap-5">
          <PaperTradeCard symbol={symbol} live={!d.account.closed_at} onPick={(price) => setPick((p) => ({ price, n: (p?.n ?? 0) + 1 }))}>
            {d.account.closed_at ? (
              <p className="m-0 text-sm text-muted">Giải đã kết thúc, tài khoản giải chỉ còn xem. Cổ phiếu chưa bán tính theo giá đóng cửa phiên cuối.</p>
            ) : (
              <PaperTicket symbol={symbol} onSymbol={setSymbol} account={d} onPlaced={reload} pick={pick} />
            )}
          </PaperTradeCard>
        </div>
      </div>
      <Card labelledBy="paper-today-h">
        <Eyebrow id="paper-today-h">Lệnh trong ngày</Eyebrow>
        <OrderRows orders={d.orders} onPick={setSymbol} onCancel={cancel} onModified={reload} account={account} busy={busy} />
        <p className="m-0 text-xs text-muted">
          Hủy trước giờ áp dụng thì mở phong tỏa ngay; hủy trong phiên thì phần đã khớp trước lúc hủy vẫn được tính sau phiên.
        </p>
      </Card>
      {resetting && (
        <Modal label="Đặt lại vốn tài khoản giả lập" onClose={() => setResetting(false)}>
          <p className="m-0">
            Hủy mọi lệnh chờ, bỏ danh mục và cấp lại {fmtMoney(d.config.capital_vnd)} tiền ảo. Lịch sử của tài khoản cũ vẫn được lưu. Đã đặt lại {fmtInt(d.resets)} lần.
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setResetting(false)}>Quay lại</Button>
            <Button onClick={doReset}>Đặt lại vốn</Button>
          </div>
        </Modal>
      )}
    </main>
  );
}
