"use client";

// Tab Lịch sử của Đầu tư giả lập (#85, docs/paper-trading.md#lịch-sử): xem lại giao dịch theo thương vụ, từ lúc mua tới lúc bán.
// Mọi con số do /api/paper/history tính (wyckoff/paper/trades.py), giao diện chỉ định dạng. Các thẻ ở components/paper/history/:
// - Hàng đầu: kỳ, mã (áp cho cả trang), lãi lỗ đã chốt tách phí và thuế.
// - Đường đi từng thương vụ hoặc cộng dồn | so sánh khi lãi và khi lỗ; nhật ký; kết quả theo lý do mua, thời gian giữ.
// Tab giữ sống (PaperTabShell): đổi kỳ, mã, tài khoản thì làm mờ số cũ tới khi số mới về; quay lại tab thì tải lại ngầm.
import { useEffect, useState } from "react";
import { ExportLink } from "@/components/forward/ForwardTestView";
import { Card, cx } from "@/components/ui/Card";
import { getPaperHistory, paperTradesCsv, withPaperAccount } from "@/lib/api";
import { fmtDate, fmtDateTime, fmtInt, fmtMoney, fmtPct2 } from "@/lib/format";
import { PAPER_HREF } from "@/lib/market";
import { rememberPaperTab } from "@/lib/paperTabCache";
import type { PaperHistory, PaperHistoryPeriod, PaperReview } from "@/lib/types";
import { Segmented } from "./assets/parts";
import { Term } from "./glossary";
import { Journal } from "./history/Journal";
import { realizedTone } from "./history/parts";
import { GroupCard, WinLossCard } from "./history/SummaryCards";
import { TradeChartCard } from "./history/TradeCharts";
import { TradeDrawer } from "./history/TradeDrawer";
import { LoadError } from "./LoadError";
import { usePaperAccount } from "./PaperAccount";
import { onPaperTabClick, usePaperTabActivated, usePaperTabActive } from "./PaperTabShell";
import { EmptyState } from "./ui/EmptyState";
import { FIELD } from "./ui/Filters";

const PERIODS: { id: PaperHistoryPeriod; label: string; title: string }[] = [
  { id: "1m", label: "1T", title: "1 tháng gần nhất" },
  { id: "3m", label: "3T", title: "3 tháng gần nhất" },
  { id: "quarter", label: "Quý", title: "Từ đầu quý này" },
  { id: "all", label: "Tất cả", title: "Từ lúc mở tài khoản" },
];

type Query = { account: string | null; period: PaperHistoryPeriod; symbol: string | null };
const same = (a: Query, b: Query) => a.account === b.account && a.period === b.period && a.symbol === b.symbol;

/** `latest`: số mới do PaperTabShell tải sau khi đã hiện bản cache (không dựng lại biểu đồ). */
export function PaperHistoryView({ initial, latest = null }: { initial: PaperHistory; latest?: PaperHistory | null }) {
  const account = usePaperAccount();
  const active = usePaperTabActive("history");
  const [filter, setFilter] = useState({ period: initial.review.period, symbol: initial.review.symbol });
  const [view, setView] = useState<{ d: PaperHistory; q: Query }>({ d: initial, q: { account, ...filter } });
  const [error, setError] = useState(false);
  const [tick, setTick] = useState(0);
  const [hover, setHover] = useState<number | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const [drafts, setDrafts] = useState<Record<number, string>>({});     // ghi chú đang gõ dở, giữ khi đóng ngăn
  usePaperTabActivated("history", () => { setOpen(null); setTick((n) => n + 1); });
  const [prevAccount, setPrevAccount] = useState(account);
  if (account !== prevAccount) {      // tài khoản khác: bỏ mã đang lọc, ngăn đang mở, lỗi của tài khoản trước
    setPrevAccount(account);
    setFilter({ period: filter.period, symbol: null });
    setOpen(null);
    setError(false);
  }
  const query: Query = { account, ...filter };
  const [prevLatest, setPrevLatest] = useState(latest);
  if (latest !== prevLatest) {
    setPrevLatest(latest);
    if (latest && same({ account, period: latest.review.period, symbol: latest.review.symbol }, query)) setView({ d: latest, q: query });
  }
  const stale = !same(view.q, query);
  const { period, symbol } = filter;
  useEffect(() => {
    if (tick === 0 && !stale) return;
    const ctl = new AbortController();
    getPaperHistory(account, period, symbol, ctl.signal)
      .then((d) => { setView({ d, q: { account, period, symbol } }); setError(false); })
      .catch(() => { if (!ctl.signal.aborted) setError(true); });
    return () => ctl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick, account, period, symbol]);
  // Bản cho loading.tsx khi quay lại tab (lib/paperTabCache.ts)
  useEffect(() => { rememberPaperTab("history", view.q.account, view.d); }, [view]);
  const { d } = view;
  const r = d.review;
  const pick = (next: Partial<typeof filter>) => {
    // Đang báo lỗi thì ô lọc hiện theo số cũ: đổi tiếp từ đúng cái đang thấy, không giữ ngầm lựa chọn vừa tải hỏng
    setFilter((f) => ({ ...(error ? { period: r.period, symbol: r.symbol } : f), ...next }));
    if (error) { setError(false); setTick((n) => n + 1); }
  };
  const saved = (id: number, note: string | null) => {
    setDrafts((x) => Object.fromEntries(Object.entries(x).filter(([k]) => Number(k) !== id)));
    setView((v) => ({ ...v, d: { ...v.d, review: { ...v.d.review, trades: v.d.review.trades.map((t) => (t.id === id ? { ...t, note } : t)) } } }));
  };
  const loading = stale && !error;
  const wrongAccount = view.q.account !== account;
  const shownPeriod = PERIODS.find((p) => p.id === r.period)?.label ?? "";
  return (
    <main className="flex flex-col gap-4 sm:gap-5" aria-busy={loading || undefined}>
      {error && <LoadError onRetry={() => { setError(false); setTick((n) => n + 1); }}
        message={wrongAccount ? "Không tải được lịch sử của tài khoản này. Bên dưới vẫn là số của tài khoản trước."
          : `Chưa cập nhật được lịch sử. Đang hiện kỳ ${shownPeriod}${r.symbol ? `, mã ${r.symbol}` : ""}, số lúc ${fmtDateTime(d.as_of)}.`} />}
      {!r.traded ? <Card><EmptyState title="Chưa có thương vụ nào để xem lại"
        text="Khi một lệnh mua khớp rồi được bán ra, trang này vẽ lại đường đi của giá từ lúc mua tới lúc bán, cùng phí, thuế và lãi lỗ."
        action={<a href={withPaperAccount(PAPER_HREF, account)} onClick={(e) => onPaperTabClick(e, PAPER_HREF)}
          className="mt-2 inline-flex h-11 items-center rounded-lg bg-pos px-[18px] text-sm font-semibold text-on-pos no-underline transition-colors hover:bg-pos-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pos">Đặt lệnh đầu tiên</a>} /></Card> : (
        <>
          <div className="flex flex-wrap items-center gap-2 sm:justify-end">
            <Segmented label="Chọn kỳ" value={error ? r.period : period} onChange={(p) => pick({ period: p })} options={PERIODS} />
            <select aria-label="Lọc theo mã" value={(error ? r.symbol : symbol) ?? ""} onChange={(e) => pick({ symbol: e.target.value || null })} className={cx(FIELD, "max-sm:h-11 max-sm:flex-1")}>
              <option value="">Tất cả mã</option>
              {r.symbols.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
            <ExportLink size="sm" href={paperTradesCsv(r.period, r.symbol, account)} title="Tải thương vụ của kỳ và mã đang chọn, kèm ghi chú, dạng CSV" className="max-sm:h-11 max-sm:flex-1" />
          </div>
          {r.total.sells > 0 ? (
            <>
              <Hero r={r} dim={loading} />
              <div className="grid min-w-0 grid-cols-1 gap-4 sm:gap-5 wide:grid-cols-12">
                <TradeChartCard r={r} hover={hover} onHover={setHover} onOpen={setOpen} dim={loading} />
                <WinLossCard r={r} dim={loading} />
              </div>
            </>
          ) : <Card><EmptyState compact title={r.period === "all" && !r.symbol ? "Chưa bán thương vụ nào" : "Chưa bán thương vụ nào trong kỳ này"}
            text={r.period === "all" && !r.symbol ? "Lãi lỗ và đường đi của giá hiện ở đây sau lần bán đầu tiên." : "Chọn kỳ dài hơn hoặc mã khác để xem lại."} /></Card>}
          <Journal d={d} account={account} hover={hover} onHover={setHover} onOpen={setOpen} dim={loading} />
          {r.by_reason.length > 0 && (
            <div className="grid min-w-0 grid-cols-1 gap-4 sm:gap-5 wide:grid-cols-2">
              <GroupCard id="paper-by-reason-h" title="Theo lý do mua" note="Lý do bạn chọn khi đặt lệnh mua" rows={r.by_reason} dim={loading} />
              <GroupCard id="paper-by-hold-h" title="Theo thời gian giữ" note="Từ phiên mua tới lần bán gần nhất" rows={r.by_hold} dim={loading} />
            </div>
          )}
          <p className="m-0 max-w-[90ch] text-[13px] text-muted">
            Mỗi thương vụ là một lệnh mua; phần bán tính vào lệnh mua cũ nhất trước (FIFO), đã trừ phí và thuế.
            {r.fifo_gap !== 0 && <> Tổng ở đầu trang tính theo giá vốn bình quân như tab Tài sản, nên cộng các thương vụ lệch <span className="font-mono tabular-nums">{fmtMoney(r.fifo_gap, true)}</span>.</>}
            {r.earlier_vnd !== 0 && <> Có thương vụ bán nhiều lần đã chốt <span className="font-mono tabular-nums">{fmtMoney(r.earlier_vnd, true)}</span> trước kỳ này; số đó nằm trong lãi lỗ của thương vụ, không nằm trong tổng của kỳ.</>}
            {" "}Trang này mô tả giao dịch đã qua của bạn, không phải khuyến nghị mua bán.
          </p>
        </>
      )}
      {/* Ngăn vẽ ở body nên không ẩn theo tab: tab khác đang hiện thì đóng */}
      <TradeDrawer t={!active || wrongAccount ? null : r.trades.find((t) => t.id === open) ?? null} account={account} draft={open == null ? undefined : drafts[open]}
        onDraft={(id, text) => setDrafts((x) => ({ ...x, [id]: text }))} onSaved={saved} onClose={() => setOpen(null)} />
    </main>
  );
}

function Hero({ r, dim }: { r: PaperReview; dim: boolean }) {
  const t = r.total;
  const n = r.stats.count;
  return (
    <section aria-labelledby="paper-realized-h" className={cx("flex flex-wrap items-end justify-between gap-x-10 gap-y-4 transition-opacity", dim && "opacity-60")}>
      <div className="min-w-0">
        <h2 id="paper-realized-h" className="m-0 flex items-center gap-1 text-[15px] font-medium text-muted">Lãi lỗ đã chốt{r.symbol && ` của ${r.symbol}`} <Term k="realized" /></h2>
        <p className={cx("m-0 text-[34px] leading-tight font-semibold tracking-tight whitespace-nowrap tabular-nums sm:text-[50px]", realizedTone(t.realized_vnd))}>{fmtMoney(t.realized_vnd, true)}</p>
        <p className="m-0 mt-1 text-sm text-muted tabular-nums">
          {fmtInt(n)} thương vụ đã bán từ {fmtDate(r.from)}, {fmtInt(r.stats.win.count)} có lãi. Trên giá vốn đã bán: <span className={cx("font-mono font-semibold", realizedTone(t.realized_vnd))}>{fmtPct2(t.realized_pct)}</span>
        </p>
      </div>
      <dl className="m-0 flex flex-wrap gap-x-7 gap-y-2 max-sm:w-full max-sm:justify-between max-sm:gap-x-3">
        <Part label="Trước phí, thuế" value={fmtMoney(t.gross_vnd, true)} tone={realizedTone(t.gross_vnd)} />
        <Part label="Phí giao dịch" value={fmtMoney(-t.fee_vnd)} />
        <Part label="Thuế bán" value={fmtMoney(-t.tax_vnd)} />
      </dl>
    </section>
  );
}

function Part({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-[13px] text-muted">{label}</dt>
      <dd className={cx("m-0 font-mono text-[13px] font-semibold whitespace-nowrap tabular-nums sm:text-[17px]", tone ?? "text-fg")}>{value}</dd>
    </div>
  );
}
