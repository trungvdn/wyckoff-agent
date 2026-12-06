"use client";

// Tab Tài sản của Đầu tư giả lập (#85, docs/paper-trading.md#tài-sản): mọi con số do /api/paper/assets tính
// (wyckoff/paper/assets.py), giao diện chỉ định dạng theo lib/format.ts.
// - Tầng 1 và 2 chung một hàng trên màn rộng (lưới 12 cột: 8 | 4).
// - Tầng 1: 4 chỉ số tóm tắt và biểu đồ vùng NAV theo kỳ (7N, 1T, 3T, Quý, Tất cả), bật/tắt đường VN-Index quy đổi.
// - Tầng 2: donut cơ cấu tài sản (cổ phiếu, tiền khả dụng, tiền chờ về, tiền phong tỏa), dư nợ Margin trừ riêng bên dưới
//   vì là số âm; tỷ trọng từng mã đang giữ.
// - Tầng 3: nguồn gốc biến động (đã chốt, tạm tính, phí thuế, lãi vay) và đóng góp theo mã | biến động theo phiên.
// Tab giữ sống (PaperTabShell): đổi kỳ, đổi tài khoản, quay lại tab thì tải lại và giữ số cũ (làm mờ) tới khi số mới về,
// biểu đồ không dựng lại.
import { AreaSeries, ColorType, CrosshairMode, LineSeries, LineStyle, createChart, type IChartApi, type ISeriesApi, type Time } from "lightweight-charts";
import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { tickLabel, timeToIso } from "@/components/dashboard/chartTime";
import { Card, CardHeader, Eyebrow, cx } from "@/components/ui/Card";
import { HelpTip } from "@/components/ui/HelpTip";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Skeleton";
import { getPaper, getPaperAssets } from "@/lib/api";
import { fmtBoardPrice, fmtCompactVnd, fmtDate, fmtDateTime, fmtInt, fmtMoney, fmtPct2, fmtPnl, fmtWeight } from "@/lib/format";
import { rememberPaperTab } from "@/lib/paperTabCache";
import type { PaperAssetPeriod, PaperAssets, PaperPosition } from "@/lib/types";
import { useTheme } from "@/lib/useTheme";
import { PRICE_STATE_CLS, pnlTone } from "./labels";
import { usePaperAccount } from "./PaperAccount";
import { usePaperTabActivated, useSendToOrder } from "./PaperTabShell";
import { DetailList, Drawer } from "./ui/Drawer";
import { EmptyState } from "./ui/EmptyState";
import { T_HEAD, T_TABLE, T_WRAP, TD, TD_NUM, TH, TH_NUM, TR_CLICK } from "./ui/table";

const PERIODS: { id: PaperAssetPeriod; label: string; title: string }[] = [
  { id: "7d", label: "7N", title: "7 ngày gần nhất" },
  { id: "1m", label: "1T", title: "1 tháng gần nhất" },
  { id: "3m", label: "3T", title: "3 tháng gần nhất" },
  { id: "quarter", label: "Quý", title: "Từ đầu quý này" },
  { id: "all", label: "Tất cả", title: "Từ lúc mở tài khoản" },
];

/** Màu lát donut và chấm chú thích (token alloc-* trong globals.css). Viết đủ tên lớp để Tailwind sinh tiện ích. */
const SLICE_CLS: Record<PaperAssets["allocation"]["slices"][number]["key"], { stroke: string; bg: string }> = {
  stock: { stroke: "stroke-alloc-stock", bg: "bg-alloc-stock" },
  cash: { stroke: "stroke-alloc-cash", bg: "bg-alloc-cash" },
  pending: { stroke: "stroke-alloc-pending", bg: "bg-alloc-pending" },
  locked: { stroke: "stroke-alloc-locked", bg: "bg-alloc-locked" },
};

/** Số tiền có dấu: bằng 0 thì màu chữ phụ (dòng chưa phát sinh), khác 0 xanh / đỏ. */
const signedTone = (x: number) => (x === 0 ? "text-muted" : pnlTone(x));
/** Lãi vay Margin (số âm khi đã trả lãi): chưa phát sinh thì màu chữ phụ, có lãi vay thì đỏ. */
const interestTone = (x: number) => (x < 0 ? "text-neg" : "text-muted");

/** `latest`: số mới do PaperTabShell tải sau khi đã hiện bản cache (không dựng lại biểu đồ). */
export function PaperAssetsView({ initial, latest = null }: { initial: PaperAssets; latest?: PaperAssets | null }) {
  const account = usePaperAccount();
  const [period, setPeriod] = useState<PaperAssetPeriod>(initial.period);
  const [view, setView] = useState({ d: initial, account, period: initial.period });
  const [showIndex, setShowIndex] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  usePaperTabActivated("assets", () => setTick((t) => t + 1));
  const [prevLatest, setPrevLatest] = useState(latest);
  if (latest !== prevLatest) {
    setPrevLatest(latest);
    if (latest && latest.period === period && view.account === account) setView({ d: latest, account, period });
  }
  const loading = view.account !== account || view.period !== period;
  useEffect(() => {
    if (tick === 0 && view.account === account && view.period === period) return;
    const ctl = new AbortController();
    getPaperAssets(period, account, ctl.signal)
      .then((d) => { setView({ d, account, period }); setError(null); })
      .catch((err: unknown) => {
        if (ctl.signal.aborted) return;
        setError(err instanceof Error ? err.message : "Không tải được số liệu tài sản.");
      });
    return () => ctl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick, account, period]);
  // Bản cho loading.tsx khi quay lại tab (lib/paperTabCache.ts); chỉ ghi khi số đang hiện đúng tài khoản trên URL
  useEffect(() => { if (view.account === account) rememberPaperTab("assets", account, view.d); }, [view, account]);
  const d = view.d;
  return (
    <main className="flex flex-col gap-4 sm:gap-5" aria-busy={loading || undefined}>
      {/* Tầng trên: tăng trưởng NAV 8/12, cơ cấu tài sản 4/12 trên màn rộng */}
      <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-12">
        <GrowthCard d={d} period={period} onPeriod={setPeriod} showIndex={showIndex} onShowIndex={setShowIndex} dim={loading} error={error} />
        <AllocationCard d={d} dim={loading && view.account !== account} />
      </div>
      <HoldingsCard weights={d.allocation.holdings} tick={tick} />
      <div className="grid min-w-0 gap-4 sm:gap-5 lg:grid-cols-2">
        <AttributionCard d={d} dim={loading && view.account !== account} />
        <DailyCard d={d} dim={loading} />
      </div>
    </main>
  );
}

/* ------------------------------------------------------------------ Danh mục nắm giữ */

/**
 * Bảng cổ phiếu đang giữ: giá vốn, giá gần nhất, giá trị, tỷ trọng, lãi lỗ tạm tính và trong phiên, từ /api/paper (cùng
 * nguồn với Danh mục ở tab Đặt lệnh; không thêm API). Bấm một dòng mở ngăn chi tiết, có nút sang Đặt lệnh của mã.
 */
function HoldingsCard({ weights, tick }: { weights: PaperAssets["allocation"]["holdings"]; tick: number }) {
  const account = usePaperAccount();
  const sendToOrder = useSendToOrder();
  const [state, setState] = useState<{ rows: PaperPosition[] | null; account: string | null; error: string | null }>({ rows: null, account, error: null });
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => {
    const ctl = new AbortController();
    getPaper(ctl.signal, account)
      .then((o) => setState({ rows: o.positions, account, error: null }))
      .catch((err: unknown) => {
        if (ctl.signal.aborted) return;
        setState((s) => ({ ...s, error: err instanceof Error ? err.message : "Không tải được danh mục." }));
      });
    return () => ctl.abort();
  }, [account, tick]);
  const rows = state.rows?.filter((p) => p.quantity > 0 || p.pending > 0) ?? null;
  const weight = new Map(weights.map((h) => [h.symbol, h.pct]));
  const pos = open && rows ? rows.find((p) => p.symbol === open) ?? null : null;
  const dim = state.account !== account;
  return (
    <Card labelledBy="paper-assets-holdings-h">
      <CardHeader>
        <Eyebrow id="paper-assets-holdings-h">Cổ phiếu đang nắm giữ</Eyebrow>
        {rows && rows.length > 0 && <span className="text-xs text-muted">{fmtInt(rows.length)} mã · bấm một dòng để xem chi tiết</span>}
      </CardHeader>
      {state.error && <p role="alert" className="m-0 text-sm text-neg">{state.error}</p>}
      {rows == null ? (
        <div aria-busy="true" className="flex flex-col gap-1"><Skeleton /><Skeleton /><Skeleton /></div>
      ) : rows.length === 0 ? (
        <EmptyState compact title="Chưa nắm giữ cổ phiếu nào" text="Mua ở tab Đặt lệnh hoặc bấm một mã ở Bảng giá. Cổ phiếu chờ về T+2 cũng hiện ở đây." />
      ) : (
        <div className={cx(T_WRAP, "transition-opacity", dim && "opacity-60")}>
          <table className={cx(T_TABLE, "min-w-[880px]")}>
            <caption className="sr-only">Cổ phiếu đang nắm giữ, bấm một dòng để xem chi tiết</caption>
            <thead>
              <tr className={T_HEAD}>
                <th className={TH}>Mã</th>
                <th className={TH_NUM}>Tổng KL</th>
                <th className={TH_NUM}>Khả dụng</th>
                <th className={TH_NUM}>Giá vốn</th>
                <th className={TH_NUM}>Giá hiện tại</th>
                <th className={TH_NUM}>Giá trị</th>
                <th className={TH_NUM}>Tỷ trọng</th>
                <th className={TH_NUM}>Lãi lỗ tạm tính</th>
                <th className={TH_NUM}>Trong phiên</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.symbol} tabIndex={0} className={TR_CLICK} aria-label={`${p.symbol}, mở chi tiết vị thế`}
                  onClick={() => setOpen(p.symbol)}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setOpen(p.symbol); } }}>
                  <td className={cx(TD, "font-mono font-semibold")}>{p.symbol}</td>
                  <td className={TD_NUM}>{fmtInt(p.quantity + p.pending)}</td>
                  <td className={cx(TD_NUM, "text-fg-2")}>{fmtInt(p.available)}</td>
                  <td className={TD_NUM}>{fmtBoardPrice(p.avg_cost)}</td>
                  <td className={cx(TD_NUM, p.price_state ? PRICE_STATE_CLS[p.price_state] : "text-fg")}>{fmtBoardPrice(p.price)}</td>
                  <td className={TD_NUM}>{fmtMoney(p.market_value)}</td>
                  <td className={cx(TD_NUM, "text-fg-2")}>
                    {fmtWeight(weight.get(p.symbol) ?? null)}
                    <span aria-hidden="true" className="mt-1 ml-auto block h-1 w-14 overflow-hidden rounded-full bg-raised">
                      <span className="block h-full rounded-full bg-alloc-stock" style={{ width: `${Math.min(100, weight.get(p.symbol) ?? 0)}%` }} />
                    </span>
                  </td>
                  <td className={cx(TD_NUM, pnlTone(p.unrealized_vnd))}>
                    {fmtPnl(p.unrealized_vnd)}
                    <span className="block text-xs">{p.unrealized_pct == null ? "" : fmtPct2(p.unrealized_pct)}</span>
                  </td>
                  <td className={cx(TD_NUM, pnlTone(p.day_pnl_vnd))}>
                    {p.day_pnl_vnd == null ? <span className="text-muted">—</span> : fmtPnl(p.day_pnl_vnd)}
                    <span className="block text-xs">{p.day_pnl_pct == null ? "" : fmtPct2(p.day_pnl_pct)}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Drawer open={pos != null} onClose={() => setOpen(null)} title={pos ? `Vị thế ${pos.symbol}` : ""}
        subtitle={pos && (pos.price_at ? `Giá lúc ${fmtDateTime(pos.price_at)}` : "Giá đóng cửa gần nhất")}
        footer={pos && (
          <>
            <Button variant="ghost" className="h-9 px-4" onClick={() => { setOpen(null); sendToOrder(pos.symbol, "sell"); }}>Đặt lệnh Bán</Button>
            <Button className="h-9 px-4" onClick={() => { setOpen(null); sendToOrder(pos.symbol, "buy"); }}>Đặt lệnh Mua</Button>
          </>
        )}>
        {pos && (
          <>
            <DetailList title="Khối lượng" rows={[
              { label: "Đã về tài khoản", value: fmtInt(pos.quantity) },
              { label: "Khả dụng để bán", value: fmtInt(pos.available) },
              { label: "Chờ về (T+2)", value: fmtInt(pos.pending) },
              { label: "Phong tỏa lệnh bán", value: fmtInt(pos.locked) },
            ]} />
            <DetailList title="Giá và giá trị" rows={[
              { label: "Giá vốn bình quân", value: fmtBoardPrice(pos.avg_cost) },
              { label: "Giá hiện tại", value: fmtBoardPrice(pos.price), tone: pos.price_state ? PRICE_STATE_CLS[pos.price_state] : undefined },
              { label: "Tham chiếu · Trần · Sàn", value: (
                <span><span className="text-ref">{fmtBoardPrice(pos.ref)}</span> · <span className="text-ceiling">{fmtBoardPrice(pos.ceiling)}</span> · <span className="text-floor">{fmtBoardPrice(pos.floor)}</span></span>
              ) },
              { label: "Tiền vốn", value: fmtMoney(pos.cost_vnd) },
              { label: "Giá trị thị trường", value: fmtMoney(pos.market_value), strong: true },
              { label: "Tỷ trọng trong tài sản", value: fmtWeight(weight.get(pos.symbol) ?? null) },
              ...(pos.margin_debt ? [{ label: "Dư nợ Margin", value: fmtMoney(-pos.margin_debt), tone: "text-neg" }] : []),
            ]} />
            <DetailList title="Lãi lỗ" rows={[
              { label: "Tạm tính", value: fmtPnl(pos.unrealized_vnd, pos.unrealized_pct), tone: pnlTone(pos.unrealized_vnd) },
              { label: "Đã chốt của mã", value: fmtPnl(pos.realized_vnd, pos.realized_pct), tone: pos.realized_vnd === 0 ? "text-fg" : pnlTone(pos.realized_vnd) },
              { label: "Trong phiên", value: pos.day_pnl_vnd == null ? "—" : fmtPnl(pos.day_pnl_vnd, pos.day_pnl_pct), tone: pnlTone(pos.day_pnl_vnd) },
            ]} />
            {pos.rule_count > 0 && <p className="m-0 text-xs text-muted">Mã có {fmtInt(pos.rule_count)} quy tắc bán. Xem và sửa ở Danh mục của tab Đặt lệnh.</p>}
          </>
        )}
      </Drawer>
    </Card>
  );
}

/* ------------------------------------------------------------------ Tầng 1 */

/** Một chỉ số trong dải thống kê dưới số tài sản ròng: không viền hộp, chỉ vạch ngăn mảnh như bảng điều khiển môi giới. */
function Stat({ label, value, tone, note, help }: { label: string; value: ReactNode; tone?: string; note: string; help?: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5 sm:border-l sm:border-line sm:pl-4 sm:first:border-l-0 sm:first:pl-0">
      <span className="flex items-center gap-1 text-xs text-muted">
        {label}
        {help && <HelpTip term={label} icon>{help}</HelpTip>}
      </span>
      <span className={cx("font-mono text-sm font-semibold tabular-nums sm:text-base", tone ?? "text-fg")}>{value}</span>
      <span className="line-clamp-1 min-h-4 text-xs text-faint">{note}</span>
    </div>
  );
}

/** Nền và mũi tên của nhãn biến động kỳ: tăng xanh, giảm đỏ, bằng 0 trung tính. */
function deltaChip(x: number) {
  if (x > 0) return { cls: "bg-pos-soft text-pos", arrow: "▲" };
  if (x < 0) return { cls: "bg-neg-soft text-neg", arrow: "▼" };
  return { cls: "bg-raised text-ref", arrow: "–" };
}

function GrowthCard({ d, period, onPeriod, showIndex, onShowIndex, dim, error }: {
  d: PaperAssets; period: PaperAssetPeriod; onPeriod: (p: PaperAssetPeriod) => void;
  showIndex: boolean; onShowIndex: (on: boolean) => void; dim: boolean; error: string | null;
}) {
  const k = d.kpi;
  const hasIndex = d.index_symbol != null;
  const indexOn = showIndex && hasIndex;
  const [hover, setHover] = useState<number | null>(null);
  const last = d.series.length - 1;
  const hit = hover != null ? d.series[hover] : undefined;
  const chip = deltaChip(k.change);
  return (
    <Card labelledBy="paper-assets-growth-h" className="gap-4 lg:col-span-8">
      <CardHeader>
        <span className="flex items-center gap-1">
          <Eyebrow id="paper-assets-growth-h">Tài sản ròng</Eyebrow>
          <HelpTip term="Tài sản ròng" icon>
            Tiền mặt + giá trị cổ phiếu theo giá mới nhất − dư nợ Margin. Cùng số với thẻ Tài sản ròng ở tab Đặt lệnh.
          </HelpTip>
        </span>
        <div role="group" aria-label="Chọn kỳ" className="inline-flex gap-0.5 rounded-lg border border-line bg-sunken p-0.5">
          {PERIODS.map((o) => (
            <button
              key={o.id}
              type="button"
              title={o.title}
              aria-pressed={period === o.id}
              onClick={() => onPeriod(o.id)}
              className={cx("h-10 min-w-10 cursor-pointer rounded-md px-3 text-[13px] transition-colors sm:h-7",
                period === o.id ? "bg-raised font-semibold text-fg shadow-sm" : "text-muted hover:text-fg")}
            >
              {o.label}
            </button>
          ))}
        </div>
      </CardHeader>

      {/* Số tài sản ròng lớn; rê con trỏ trên biểu đồ thì đổi theo điểm đang chỉ (như ứng dụng môi giới), chiều cao khóa cứng */}
      <div className={cx("flex flex-wrap items-end justify-between gap-x-6 gap-y-3 transition-opacity", dim && "opacity-60")}>
        <div className="flex min-w-0 flex-col gap-1.5">
          <span className="font-mono text-3xl leading-none font-semibold text-fg tabular-nums sm:text-[2.5rem]">
            {fmtMoney(hit ? hit.nav : k.nav)}
          </span>
          <div className="flex h-11 flex-wrap content-start items-center gap-x-2.5 gap-y-1 overflow-hidden text-sm sm:h-7">
            {hit ? (
              <span className="text-muted">{fmtDate(hit.date)}{hover === last && " (mới nhất)"}</span>
            ) : (
              <>
                <span className={cx("inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 font-mono font-semibold tabular-nums", chip.cls)}>
                  <span aria-hidden="true" className="text-[10px]">{chip.arrow}</span>
                  {fmtMoney(k.change, true)}
                  <span className="text-xs font-medium">({fmtPct2(k.change_pct)})</span>
                </span>
                <span className="text-xs text-muted">{PERIODS.find((o) => o.id === period)?.title.toLowerCase()}</span>
              </>
            )}
            {indexOn && (hit ? hit.vnindex != null : k.index_change_pct != null) && (
              <span className="text-xs text-muted">
                {hit ? "VN-Index quy đổi" : "VN-Index cùng kỳ"}{" "}
                <span className="font-mono text-benchmark tabular-nums">
                  {hit ? fmtMoney(hit.vnindex) : fmtPct2(k.index_change_pct)}
                </span>
              </span>
            )}
          </div>
        </div>
        <span title={hasIndex ? undefined : "Máy chủ chưa có dữ liệu VN-Index"} className={cx("inline-flex", !hasIndex && "cursor-not-allowed")}>
          <button type="button" role="switch" aria-checked={indexOn} disabled={!hasIndex} onClick={() => onShowIndex(!showIndex)}
            className="inline-flex h-10 cursor-pointer items-center gap-2 rounded text-xs text-fg-2 disabled:pointer-events-none disabled:opacity-50 sm:h-8">
            <span aria-hidden="true" className={cx("relative h-4 w-7 flex-none rounded-full transition-colors", indexOn ? "bg-benchmark" : "bg-line-strong")}>
              <span className={cx("absolute top-0.5 size-3 rounded-full bg-white transition-[left]", indexOn ? "left-[14px]" : "left-0.5")} />
            </span>
            So với VN-Index
          </button>
        </span>
      </div>

      <NavChart d={d} showIndex={indexOn} dim={dim} onHover={setHover} />

      <div className="flex min-h-5 flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
        <span className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="h-0.5 w-4 rounded-full bg-nav" />Tài sản ròng</span>
        {indexOn && (
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="w-4 border-t-2 border-dashed border-benchmark" />VN-Index quy đổi cùng vốn đầu kỳ
          </span>
        )}
        <span className="text-faint">{fmtDate(d.from)} – {fmtDate(d.to)} · giá đóng cửa từng phiên, điểm cuối theo giá mới nhất</span>
      </div>

      <div className={cx("grid grid-cols-2 gap-x-4 gap-y-3 border-t border-line pt-4 transition-opacity sm:grid-cols-4", dim && "opacity-60")}>
        <Stat label="Vốn ban đầu" value={fmtMoney(k.capital)} note={`Từ ${fmtDate(d.from)}`} />
        <Stat label="Đỉnh tài sản" value={fmtMoney(k.peak)} note={`Ngày ${fmtDate(k.peak_date)}`} />
        <Stat label="Max Drawdown" value={k.max_drawdown_pct == null ? "—" : fmtPct2(k.max_drawdown_pct)}
          tone={k.max_drawdown_pct ? "text-neg" : undefined} note="Sụt giảm lớn nhất từ đỉnh"
          help="Mức giảm lớn nhất của tài sản ròng tính từ đỉnh trước đó trong kỳ đang chọn, theo giá đóng cửa từng phiên." />
        <Stat label="VN-Index cùng kỳ" value={k.index_change_pct == null ? "—" : fmtPct2(k.index_change_pct)}
          tone={k.index_change_pct == null ? "text-muted" : pnlTone(k.index_change_pct)} note="Mốc so sánh thị trường" />
      </div>
      {error && <p role="alert" className="m-0 text-xs text-neg">{error}</p>}
    </Card>
  );
}

/** Biểu đồ vùng NAV và đường VN-Index quy đổi. Dựng một lần mỗi bộ màu; số mới chỉ setData. */
function NavChart({ d, showIndex, dim, onHover }: { d: PaperAssets; showIndex: boolean; dim: boolean; onHover: (i: number | null) => void }) {
  const theme = useTheme();
  const boxRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<{ chart: IChartApi; nav: ISeriesApi<"Area">; index: ISeriesApi<"Line"> } | null>(null);
  const seriesRef = useRef(d.series);
  const onHoverRef = useRef(onHover);
  useEffect(() => { onHoverRef.current = onHover; });
  useEffect(() => { seriesRef.current = d.series; });

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const css = getComputedStyle(document.documentElement);
    const color = (name: string) => css.getPropertyValue(`--color-${name}`).trim();
    const chart = createChart(box, {
      width: box.clientWidth,
      height: box.clientHeight,
      layout: { background: { type: ColorType.Solid, color: color("surface") }, textColor: color("muted"),
        fontFamily: getComputedStyle(box).fontFamily, fontSize: 11, attributionLogo: false },
      grid: { vertLines: { visible: false }, horzLines: { color: color("grid") } },
      crosshair: { mode: CrosshairMode.Magnet, vertLine: { color: color("fg-2"), labelBackgroundColor: color("raised") },
        horzLine: { color: color("fg-2"), labelBackgroundColor: color("raised") } },
      rightPriceScale: { borderColor: color("line-strong"), scaleMargins: { top: 0.12, bottom: 0.08 } },
      timeScale: { borderColor: color("line-strong"), fixLeftEdge: true, fixRightEdge: true, tickMarkFormatter: tickLabel },
      localization: { locale: "vi-VN", timeFormatter: (t: Time) => fmtDate(timeToIso(t)) },
      handleScroll: false,
      handleScale: false,
    });
    const priceFormat = { type: "custom" as const, formatter: (x: number) => fmtCompactVnd(x, true), minMove: 1 };
    const nav = chart.addSeries(AreaSeries, {
      lineColor: color("nav"), topColor: color("nav-fill"), bottomColor: "transparent", lineWidth: 2,
      priceLineVisible: false, lastValueVisible: true, priceFormat,
    });
    const index = chart.addSeries(LineSeries, {
      color: color("benchmark"), lineWidth: 2, lineStyle: LineStyle.Dashed, priceLineVisible: false, lastValueVisible: false,
      crosshairMarkerVisible: false, priceFormat,
    });
    chart.subscribeCrosshairMove((p) => {
      const n = seriesRef.current.length;
      const i = p.point && p.logical !== undefined ? Math.round(p.logical) : null;
      onHoverRef.current(i !== null && i >= 0 && i < n ? i : null);
    });
    const ro = new ResizeObserver(() => chart.resize(box.clientWidth, box.clientHeight));
    ro.observe(box);
    chartRef.current = { chart, nav, index };
    return () => {
      ro.disconnect();
      chartRef.current = null;
      chart.remove();
    };
  }, [theme]);

  useEffect(() => {
    const c = chartRef.current;
    if (!c) return;
    c.nav.setData(d.series.map((p) => ({ time: p.date as Time, value: p.nav })));
    c.index.setData(showIndex ? d.series.filter((p) => p.vnindex != null).map((p) => ({ time: p.date as Time, value: p.vnindex as number })) : []);
    c.chart.timeScale().fitContent();
  }, [d.series, showIndex, theme]);

  const last = d.series.length - 1;
  const label = `Biểu đồ tài sản ròng từ ${fmtDate(d.from)} đến ${fmtDate(d.to)}: ${fmtMoney(d.series[0]?.nav)} lên ${fmtMoney(d.series[last]?.nav)}`;
  return (
    <div ref={boxRef} role="img" aria-label={label} onMouseLeave={() => onHover(null)}
      className={cx("h-[260px] w-full min-w-0 transition-opacity sm:h-[340px]", dim && "opacity-60")} />
  );
}

/* ------------------------------------------------------------------ Tầng 2 */

type SliceKey = PaperAssets["allocation"]["slices"][number]["key"];

/** Donut cơ cấu tài sản. Rê chuột vào một phần: phần đó dày lên, các phần khác mờ đi, tooltip theo con trỏ ghi tên, số
 *  tiền, tỷ trọng; dòng chú thích tương ứng cũng sáng lên (`active` do AllocationCard giữ). */
function Donut({ slices, nav, active, onActive }: {
  slices: PaperAssets["allocation"]["slices"]; nav: number; active: SliceKey | null; onActive: (k: SliceKey | null) => void;
}) {
  const R = 70;
  const C = 2 * Math.PI * R;
  const box = useRef<HTMLDivElement>(null);
  const [tip, setTip] = useState<{ x: number; y: number } | null>(null);
  const shown = slices.filter((s) => s.value > 0);
  const total = shown.reduce((n, s) => n + s.value, 0);
  const gap = shown.length > 1 ? 2 : 0;
  let offset = 0;
  const label = `Cơ cấu tài sản: ${shown.map((s) => `${s.label} ${fmtWeight(s.pct)}`).join(", ")}`;
  const hit = active ? slices.find((s) => s.key === active) : undefined;
  const move = (e: MouseEvent) => {
    const r = box.current?.getBoundingClientRect();
    if (r) setTip({ x: e.clientX - r.left, y: e.clientY - r.top });
  };
  return (
    <div ref={box} className="relative mx-auto size-[180px] flex-none" onMouseLeave={() => { onActive(null); setTip(null); }}>
      <svg viewBox="0 0 180 180" className="size-full -rotate-90 overflow-visible" role="img" aria-label={label}>
        <circle cx="90" cy="90" r={R} fill="none" strokeWidth="22" className="stroke-raised" />
        {total > 0 && shown.map((s) => {
          const len = (s.value / total) * C;
          const arc = (
            <circle key={s.key} cx="90" cy="90" r={R} fill="none" strokeWidth={active === s.key ? 28 : 22}
              className={cx(SLICE_CLS[s.key].stroke, "cursor-pointer transition-[stroke-width,opacity] duration-150",
                active && active !== s.key && "opacity-40")}
              strokeDasharray={`${Math.max(0, len - gap)} ${C - Math.max(0, len - gap)}`} strokeDashoffset={-offset}
              onMouseEnter={(e) => { onActive(s.key); move(e); }} onMouseMove={move} />
          );
          offset += len;
          return arc;
        })}
      </svg>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-[11px] text-muted">Tài sản ròng</span>
        <span className="font-mono text-base font-semibold text-fg tabular-nums">{fmtCompactVnd(nav, true)}</span>
      </div>
      {hit && tip && (
        // Nửa trái donut: tooltip mọc sang phải con trỏ, nửa phải: sang trái, để không tràn ra ngoài mép thẻ
        <div role="tooltip" style={{ left: tip.x, top: tip.y }}
          className={cx("pointer-events-none absolute z-20 -translate-y-[calc(100%+10px)] rounded-md",
            tip.x < 90 ? "translate-x-2" : "-translate-x-[calc(100%+8px)]",
            "border border-line-strong bg-raised px-2.5 py-1.5 text-xs whitespace-nowrap shadow-lg")}>
          <span className="flex items-center gap-1.5 font-medium text-fg">
            <span aria-hidden="true" className={cx("size-2 rounded-sm", SLICE_CLS[hit.key].bg)} />{hit.label}
          </span>
          <span className="mt-0.5 flex items-baseline gap-2 font-mono tabular-nums">
            <span className="text-fg">{fmtMoney(hit.value)}</span>
            <span className="text-muted">{fmtWeight(hit.pct)}</span>
          </span>
        </div>
      )}
    </div>
  );
}

function AllocationCard({ d, dim }: { d: PaperAssets; dim: boolean }) {
  const a = d.allocation;
  const maxPct = Math.max(0, ...a.holdings.map((h) => h.pct ?? 0));
  const [active, setActive] = useState<SliceKey | null>(null);
  return (
    <Card labelledBy="paper-assets-alloc-h" className="lg:col-span-4">
      <span className="flex items-center gap-1">
        <Eyebrow id="paper-assets-alloc-h">Cơ cấu tài sản</Eyebrow>
        <HelpTip term="Cơ cấu tài sản" icon>
          Tỷ trọng tính trên tổng tài sản trước nợ (cổ phiếu theo giá mới nhất cộng các khoản tiền). Dư nợ Margin không
          phải tài sản nên trừ riêng để ra tài sản ròng.
        </HelpTip>
      </span>
      {/* Thẻ chiếm 4/12 bề ngang: xếp dọc (donut và chú giải, rồi tỷ trọng từng mã); donut nằm cạnh chú giải khi thẻ đủ rộng
          (container query theo bề rộng thẻ, không theo màn hình) */}
      <div className={cx("@container flex min-w-0 flex-col gap-5 transition-opacity", dim && "opacity-60")}>
        <div className="flex min-w-0 flex-col items-center gap-4 @md:flex-row @md:items-center">
          <Donut slices={a.slices} nav={a.nav} active={active} onActive={setActive} />
          <dl className="m-0 flex w-full min-w-0 flex-col gap-1.5 text-sm">
            {a.slices.map((s) => (
              <div key={s.key} onMouseEnter={() => s.value > 0 && setActive(s.key)} onMouseLeave={() => setActive(null)}
                className={cx("-mx-1.5 flex items-center justify-between gap-3 rounded px-1.5 transition-[background-color,opacity] duration-150",
                  active === s.key && "bg-raised", active && active !== s.key && "opacity-50")}>
                {/* Thẻ hẹp (4/12 cột): nhãn dài xuống dòng thay vì bị cắt, số tiền và % không co */}
                <dt className="flex min-w-0 items-center gap-2 text-fg-2">
                  <span aria-hidden="true" className={cx("size-2.5 flex-none rounded-sm", SLICE_CLS[s.key].bg)} />
                  <span className="min-w-0 leading-snug">{s.label}</span>
                </dt>
                <dd className="m-0 flex shrink-0 items-baseline gap-2 font-mono tabular-nums">
                  <span className="text-fg">{fmtMoney(s.value)}</span>
                  <span className="w-14 text-right text-xs text-muted">{fmtWeight(s.pct)}</span>
                </dd>
              </div>
            ))}
            <div className="mt-1 flex items-center justify-between gap-3 border-t border-line pt-1.5">
              <dt className="text-muted">Tổng tài sản</dt>
              <dd className="m-0 pr-16 font-mono text-fg tabular-nums">{fmtMoney(a.gross)}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted">Dư nợ Margin</dt>
              <dd className={cx("m-0 pr-16 font-mono tabular-nums", a.debt > 0 ? "text-neg" : "text-muted")}>{a.debt > 0 ? fmtMoney(-a.debt) : fmtMoney(0)}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="font-semibold text-fg">Tài sản ròng</dt>
              <dd className="m-0 pr-16 font-mono font-semibold text-fg tabular-nums">{fmtMoney(a.nav)}</dd>
            </div>
          </dl>
        </div>
        <div className="flex min-w-0 flex-col gap-2">
          <h3 className="m-0 text-xs font-medium text-muted">Tỷ trọng từng mã đang giữ</h3>
          {a.holdings.length === 0 ? (
            <p className="m-0 text-sm text-muted">Chưa nắm giữ cổ phiếu nào.</p>
          ) : (
            <ul className="m-0 flex list-none flex-col gap-2 p-0">
              {a.holdings.map((h) => (
                <li key={h.symbol} className="flex flex-col gap-1">
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="font-semibold text-fg">{h.symbol} <span className="font-mono text-xs font-normal text-muted tabular-nums">{fmtInt(h.quantity)} CP</span></span>
                    <span className="flex items-baseline gap-2 font-mono tabular-nums">
                      <span className="text-fg-2">{fmtMoney(h.value)}</span>
                      <span className="w-14 text-right text-xs text-muted">{fmtWeight(h.pct)}</span>
                    </span>
                  </div>
                  <span aria-hidden="true" className="h-1.5 overflow-hidden rounded-full bg-raised">
                    <span className="block h-full rounded-full bg-alloc-stock" style={{ width: `${maxPct > 0 ? ((h.pct ?? 0) / maxPct) * 100 : 0}%` }} />
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </Card>
  );
}

/* ------------------------------------------------------------------ Tầng 3 */

function AttributionCard({ d, dim }: { d: PaperAssets; dim: boolean }) {
  const t = d.attribution;
  const maxAbs = Math.max(0, ...t.by_symbol.map((r) => Math.abs(r.total)));
  return (
    <Card labelledBy="paper-assets-attr-h">
      <span className="flex items-center gap-1">
        <Eyebrow id="paper-assets-attr-h">Nguồn gốc biến động tài sản</Eyebrow>
        <HelpTip term="Nguồn gốc biến động tài sản" icon>
          Từ lúc mở tài khoản. Lãi/lỗ đã chốt và tạm tính tính theo giá khớp, chưa trừ phí; phí, thuế và lãi vay Margin tách
          riêng. Bốn dòng cộng lại bằng tài sản ròng trừ vốn ban đầu.
        </HelpTip>
      </span>
      <div className={cx("flex min-w-0 flex-col gap-4 transition-opacity", dim && "opacity-60")}>
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {t.rows.map((r) => {
            const rowMax = Math.max(1, ...t.rows.map((x) => Math.abs(x.value)));
            const w = (Math.abs(r.value) / rowMax) * 50;
            return (
              <li key={r.key} className="flex flex-col gap-1.5">
                <div className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="text-fg-2">{r.label}</span>
                  <span className={cx("font-mono tabular-nums", r.key === "interest" ? interestTone(r.value) : signedTone(r.value))}>{fmtMoney(r.value, true)}</span>
                </div>
                {/* Thanh phân kỳ quanh trục giữa: dương sang phải (xanh), âm sang trái (đỏ) */}
                <span aria-hidden="true" className="relative block h-1.5 rounded-full bg-raised">
                  <span className="absolute inset-y-[-2px] left-1/2 w-px bg-line-strong" />
                  {r.value !== 0 && (
                    <span className={cx("absolute inset-y-0 rounded-full", r.value > 0 ? "left-1/2 bg-pos" : "right-1/2 bg-neg")} style={{ width: `${w}%` }} />
                  )}
                </span>
              </li>
            );
          })}
        </ul>
        <div className="flex items-baseline justify-between gap-3 rounded-lg bg-sunken px-3 py-2.5 text-sm">
          <span className="font-semibold text-fg">Tổng lãi/lỗ</span>
          <span className={cx("font-mono font-semibold tabular-nums", pnlTone(t.total))}>{fmtPnl(t.total, t.total_pct)}</span>
        </div>
        <div className="flex min-w-0 flex-col gap-2">
          <h3 className="m-0 text-xs font-medium text-muted">Đóng góp lãi/lỗ theo mã (đã gồm phí, thuế)</h3>
          {t.by_symbol.length === 0 ? (
            <p className="m-0 text-sm text-muted">Chưa có giao dịch.</p>
          ) : (
            // Màn hình hiển thị 5 mã (5 dòng × ~45px + dòng tiêu đề), nhiều hơn thì cuộn dọc, tiêu đề đứng yên
            <div className="relative max-h-[262px] overflow-auto">
              <table className="w-full min-w-[420px] border-collapse text-sm">
                <thead className="sticky top-0 z-10 bg-surface">
                  <tr className="text-left text-xs text-muted">
                    <th className="py-2 pr-3 font-medium">Mã</th>
                    <th className="py-2 pr-3 text-right font-medium">Đã chốt</th>
                    <th className="py-2 pr-3 text-right font-medium">Tạm tính</th>
                    <th className="py-2 pr-1.5 text-right font-medium">Tổng</th>
                  </tr>
                </thead>
                <tbody>
                  {t.by_symbol.map((r) => (
                    <tr key={r.symbol} className="border-t border-line">
                      <td className="py-2 pr-3">
                        <span className="flex flex-col gap-1">
                          <span className="font-semibold text-fg">{r.symbol}{r.held && <span className="ml-1.5 text-xs font-normal text-muted">đang giữ</span>}</span>
                          <span aria-hidden="true" className="block h-1 w-20 overflow-hidden rounded-full bg-raised">
                            <span className={cx("block h-full rounded-full", r.total >= 0 ? "bg-pos" : "bg-neg")}
                              style={{ width: `${maxAbs > 0 ? (Math.abs(r.total) / maxAbs) * 100 : 0}%` }} />
                          </span>
                        </span>
                      </td>
                      <td className={cx("py-2 pr-3 text-right font-mono tabular-nums", signedTone(r.realized))}>{fmtMoney(r.realized, true)}</td>
                      <td className={cx("py-2 pr-3 text-right font-mono tabular-nums", r.held ? signedTone(r.unrealized) : "text-muted")}>
                        {r.held ? fmtMoney(r.unrealized, true) : "—"}
                      </td>
                      <td className={cx("py-2 pr-1.5 text-right font-mono font-semibold tabular-nums", signedTone(r.total))}>{fmtMoney(r.total, true)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}

function DailyCard({ d, dim }: { d: PaperAssets; dim: boolean }) {
  return (
    <Card labelledBy="paper-assets-daily-h">
      <span className="flex items-center gap-1">
        <Eyebrow id="paper-assets-daily-h">Lịch sử biến động theo phiên</Eyebrow>
        <HelpTip term="Lịch sử biến động theo phiên" icon>
          Tài sản ròng cuối mỗi phiên trong kỳ đang chọn, theo giá đóng cửa; phiên mới nhất theo giá mới nhất. Thay đổi so
          với phiên trước, phiên đầu tiên so với vốn ban đầu.
        </HelpTip>
      </span>
      {d.daily.length === 0 ? (
        <p className="m-0 text-sm text-muted">Chưa có phiên nào trong kỳ.</p>
      ) : (
        // Rộng màn hình lớn: khung cao đúng bằng thẻ Nguồn gốc bên cạnh (không tự kéo thẻ cao thêm), nhiều dòng thì cuộn;
        // màn hẹp xếp chồng thì giới hạn 320px
        <div className="relative min-h-0 lg:min-h-48 lg:flex-1">
        <div className={cx("max-h-80 overflow-auto transition-opacity lg:absolute lg:inset-0 lg:max-h-none", dim && "opacity-60")}>
          <table className="w-full min-w-[420px] border-collapse text-sm">
            <thead className="sticky top-0 bg-surface">
              <tr className="text-left text-xs text-muted">
                <th className="py-2 pr-3 font-medium">Ngày</th>
                <th className="py-2 pr-3 text-right font-medium">Tài sản ròng cuối phiên</th>
                <th className="py-2 pr-3 text-right font-medium">Thay đổi</th>
                <th className="py-2 text-right font-medium">%</th>
              </tr>
            </thead>
            <tbody>
              {d.daily.map((r) => (
                <tr key={r.date} className="border-t border-line">
                  <td className="py-2 pr-3 text-muted">{fmtDate(r.date)}</td>
                  <td className="py-2 pr-3 text-right font-mono text-fg tabular-nums">{fmtMoney(r.nav)}</td>
                  <td className={cx("py-2 pr-3 text-right font-mono tabular-nums", pnlTone(r.change))}>{fmtMoney(r.change, true)}</td>
                  <td className={cx("py-2 text-right font-mono tabular-nums", pnlTone(r.change))}>{fmtPct2(r.change_pct)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        </div>
      )}
    </Card>
  );
}
