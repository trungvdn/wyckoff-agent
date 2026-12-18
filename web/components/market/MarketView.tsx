"use client";

// Trang VN-Index (tab đầu của /thi-truong): tổng quan thị trường dùng hằng ngày.
// 1. Đầu trang gọn: tên trang, trạng thái phiên và giờ cập nhật (giờ Việt Nam), Làm mới, Dự đoán phiên tới, tùy chọn hiển thị.
// 2. Tổng quan 5 nhóm: điểm, trong ngày (mở, cao, thấp, tham chiếu), thanh khoản, độ rộng (bấm để xem mã), xu hướng trung hạn.
// 3. Biểu đồ (68%) và panel Nhận định thị trường 3 tab (32%, cao bằng biểu đồ ở màn rộng, không để khoảng trống).
// 4. Dải hiệu suất (bấm một mốc thì biểu đồ chuyển khung) và So với danh mục của tôi, cả chiều rộng.
// 5. Bản đồ nhiệt (58%) + Tác động chỉ số (42%), Hiệu suất ngành (62%) + Thanh khoản (38%), Sức khỏe / Wyckoff: tải khi cuộn tới.
// Mỗi thẻ ghi phiên của số liệu ("Trong phiên · 10:24", "Cuối ngày · 18/12", "Phiên trước · 17/12"): số trong phiên lấy từ
// thanh chỉ số (`/api/market/indices-intraday`), số toàn thị trường từ `/api/market/breadth` (phiên đã đóng), phân tích kỹ
// thuật từ `/api/market`. Chỉ hiện "Trong phiên" khi số liệu đang tươi; mỗi nguồn lỗi thì chỉ phần dùng nguồn đó báo lỗi.
import { ArrowRight, Briefcase, CircleAlert, Eye, History, RefreshCw, Sprout, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { TabStatus } from "@/components/layout/TabStatus";
import { cx } from "@/components/ui/Card";
import { HelpTip } from "@/components/ui/HelpTip";
import { Skeleton } from "@/components/ui/Skeleton";
import { getPaper, getPulseSummary, getWatchedSymbols } from "@/lib/api";
import { fmtChange, fmtChangePct, fmtClockVN, fmtDate, fmtDateShort, fmtDec1, fmtHourMinute, fmtInt, fmtPrice, fmtRatio, fmtShares, fmtVndWords, fmtVsBase, fmtVsDiff } from "@/lib/format";
import type { PulseSummary } from "@/lib/games/pulse";
import { PULSE_GAME_HREF } from "@/lib/market";
import { MARKET_FONT_CLASS } from "@/lib/marketFont";
import { FEED_DOT, FEED_LABEL, feedState, type FeedState } from "@/lib/marketSession";
import type { BreadthState, MarketBreadth, MarketIndexCard, MarketOverview, MarketSessionLiquidity, PaperOverview } from "@/lib/types";
import { MarketAdvanced } from "./MarketAdvanced";
import { hasSavedChart, MarketChart, type ChartMode, type LineId, type LiveBar, type RangeId } from "./MarketChart";
import { LiquidityPanel, SectorFlow } from "./MarketFlow";
import { IndexContribution, MarketHeatmap } from "./MarketMovers";
import { BreadthBar, DataTag, ma50Change5, MOMENTUM_LABEL, MOMENTUM_PP, momentumOf, Spark, STATE_META, STATE_ORDER, tone, type DataScope } from "./parts";
import { QuickViewProvider, SymbolButton } from "./QuickView";
import { MarketInsights } from "./TrendPanel";
import { INDEX_NAME, TREND } from "./trend";
import { useMarketData } from "./useMarketData";

type SectionId = "portfolio" | "movers" | "flow" | "advanced";
const SECTION_LABEL: Record<SectionId, string> = {
  portfolio: "Thị trường và danh mục của tôi", movers: "Bản đồ nhiệt và tác động chỉ số", flow: "Ngành và thanh khoản", advanced: "Sức khỏe thị trường",
};
const SECTIONS_KEY = "p2p.market.sections.v1";
const PULSE_KEY = "p2p.market.lastVisit.v1";
const IN_SESSION: FeedState[] = ["live", "lunch", "delayed"];

/** Hiện con khi khung tới gần màn hình (tải lười phần dưới trang); trước đó giữ chỗ đúng chiều cao để không giật. */
function Lazy({ minH, children }: { minH: number; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [show, setShow] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || show) return;
    if (typeof IntersectionObserver === "undefined") { setShow(true); return; } // eslint-disable-line react-hooks/set-state-in-effect
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) setShow(true); }, { rootMargin: "400px" });
    io.observe(el);
    return () => io.disconnect();
  }, [show]);
  return <div ref={ref} style={show ? undefined : { minHeight: minH }}>{show ? children : <Skeleton className="h-full min-h-[inherit] rounded-xl" />}</div>;
}

/** Nút Dự đoán phiên tới: một dòng trạng thái nhỏ. */
function PulseButton() {
  const [p, setP] = useState<PulseSummary | null>(null);
  useEffect(() => {
    const ac = new AbortController();
    getPulseSummary(ac.signal).then(setP).catch(() => setP(null));
    return () => ac.abort();
  }, []);
  const open = p?.status === "open";
  const note = !p ? null : open && !p.voted ? "Chưa gieo" : open ? "Đã gieo" : p.last?.status === "resolved" ? `Đúng ${fmtInt(p.last.correct)}/3` : `Mở ${fmtHourMinute(p.opens_at)}`;
  return (
    <Link href={PULSE_GAME_HREF} title={p ? `Dự Đoán Phiên Mai, phiên ${fmtDate(p.day)}` : "Dự Đoán Phiên Mai"}
      className={cx("inline-flex h-9 items-center gap-2 rounded-lg border px-3 text-[13px] font-medium no-underline transition-colors duration-150 max-sm:h-11",
        open && p && !p.voted ? "border-pos/50 bg-pos/10 text-fg hover:bg-pos/15" : "border-line-strong text-fg-2 hover:border-muted hover:text-fg")}>
      <Sprout aria-hidden="true" className="size-4 text-medal-gold" />
      <span className="max-sm:hidden">Dự đoán phiên {p ? fmtDateShort(p.day) : "tới"}</span>
      <span className="sm:hidden">Dự đoán</span>
      {note && <span className={cx("rounded px-1.5 py-px text-xs", open && !p?.voted ? "bg-pos/20 text-pos" : "bg-raised text-muted")}>{note}</span>}
    </Link>
  );
}

function SectionMenu({ hidden, toggle }: { hidden: ReadonlySet<SectionId>; toggle: (s: SectionId) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent) { if (e.key === "Escape") { setOpen(false); btn.current?.focus(); } return; }
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => { document.removeEventListener("pointerdown", close); document.removeEventListener("keydown", close); };
  }, [open]);
  return (
    <div ref={ref} className="relative">
      <button ref={btn} type="button" aria-expanded={open} aria-controls="market-sections" onClick={() => setOpen(!open)} title="Tùy chọn hiển thị" aria-label="Tùy chọn hiển thị"
        className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-line-strong px-2.5 text-[13px] text-fg-2 transition-colors duration-150 hover:border-muted hover:text-fg max-sm:h-11">
        <Eye aria-hidden="true" className="size-4" /><span className="max-sm:hidden">Hiển thị</span>
      </button>
      {open && (
        <div id="market-sections" role="group" aria-label="Phần hiển thị trên trang" className="absolute top-full right-0 z-30 mt-1.5 flex w-72 flex-col gap-0.5 rounded-xl border border-line-strong bg-raised p-1.5 shadow-lg">
          {(Object.keys(SECTION_LABEL) as SectionId[]).map((s) => (
            <label key={s} className="flex min-h-10 cursor-pointer items-center gap-2.5 rounded-lg px-2.5 text-[13px] text-fg hover:bg-surface">
              <input type="checkbox" checked={!hidden.has(s)} onChange={() => toggle(s)} className="size-4 accent-pos" />
              {SECTION_LABEL[s]}
            </label>
          ))}
        </div>
      )}
    </div>
  );
}

/** Số nháy nền nhẹ 400ms khi đổi giá trị (tắt khi người dùng chọn giảm chuyển động). */
function Flash({ value, children, className }: { value: unknown; children: ReactNode; className?: string }) {
  const prev = useRef(value);
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (prev.current === value) return;
    prev.current = value;
    setOn(true);
    const id = window.setTimeout(() => setOn(false), 420);
    return () => window.clearTimeout(id);
  }, [value]);
  return <span className={cx("rounded-md transition-colors duration-300 motion-reduce:transition-none", on && "bg-raised", className)}>{children}</span>;
}

type Snapshot = {
  source: "live" | "close";
  day: string;
  value: number | null;
  change: number | null;
  change_pct: number | null;
  ref: number | null;
  o: number | null; h: number | null; l: number | null;
  volume: number | null;
  value_vnd: number | null;
  value_kind: "actual" | "estimated" | "none";
  vol_ratio: number | null;
  points: number[];
  breadth: Record<BreadthState, number> | null;
  /** Danh sách mã theo trạng thái có sẵn (số độ rộng cùng phiên với dữ liệu từng mã) */
  breadth_listable: boolean;
};

function buildSnapshot(d: MarketOverview, card: MarketIndexCard | undefined,
  today: { date: string; open: number; high: number; low: number } | undefined,
  breadth: { day: string | null; counts: Record<BreadthState, number> | null; value: number | null }): Snapshot {
  const last = d.bars.at(-1);
  // Phiên DNSE mới hơn phân tích (trong phiên, hoặc sau phiên khi máy chủ chưa đồng bộ): số của thanh chỉ số
  const useLive = card && card.current_index != null && card.points_day > d.as_of;
  if (useLive) {
    const c = card!;
    // Mở, cao, thấp: gộp ở server từ nến phút và luồng trực tiếp; thiếu thì dùng nến ngày gộp từ nến phút
    const ohlc = c.day_ohlc ?? (today && today.date === c.points_day ? today : null);
    const realtimeBreadth = c.source === "realtime" && c.breadth_session === c.points_day;
    const sameBreadth = breadth.day === c.points_day;
    return {
      source: "live", day: c.points_day, value: c.current_index, change: c.change, change_pct: c.change_pct, ref: c.ref_index,
      o: ohlc?.open ?? null, h: ohlc?.high ?? null, l: ohlc?.low ?? null,
      volume: c.total_volume, value_vnd: c.total_value,
      value_kind: c.total_value == null ? "none" : c.value_estimated ? "estimated" : "actual",
      vol_ratio: null,
      points: c.points.map((p) => p.index),
      breadth: realtimeBreadth
        ? { ceiling: c.breadth.ceilings, up: c.breadth.advances - c.breadth.ceilings, unchanged: c.breadth.unchanged, down: c.breadth.declines - c.breadth.floors, floor: c.breadth.floors }
        : sameBreadth ? breadth.counts : null,
      breadth_listable: !realtimeBreadth && sameBreadth,
    };
  }
  const intradayToday = card && card.points_day === d.as_of ? card.points.map((p) => p.index) : [];
  const sameBreadth = breadth.day === d.as_of;
  return {
    source: "close", day: d.as_of, value: d.close, change: d.change, change_pct: d.change_pct,
    ref: d.bars.length > 1 ? d.bars[d.bars.length - 2].c : null,
    o: last?.o ?? null, h: last?.h ?? null, l: last?.l ?? null,
    volume: last?.v ?? null, value_vnd: sameBreadth ? breadth.value : null,
    value_kind: sameBreadth && breadth.value != null ? "estimated" : "none",
    vol_ratio: last?.vma ? last.v / last.vma : null,
    points: intradayToday,
    breadth: sameBreadth ? breadth.counts : null,
    breadth_listable: sameBreadth,
  };
}

function Cell({ label, children, className, help }: { label: ReactNode; children: ReactNode; className?: string; help?: ReactNode }) {
  return (
    <div className={cx("flex min-w-0 flex-col gap-2 px-0 wide:px-5 wide:first:pl-0 wide:last:pr-0", className)}>
      <div className="flex min-h-5 items-center gap-1.5 text-[13px] font-medium text-muted">{label}{help}</div>
      {children}
    </div>
  );
}

function SnapshotCard({ s, d, scope, name, pick, picked, liq, momentum }: {
  s: Snapshot; d: MarketOverview; scope: DataScope | null; name: string;
  pick?: (st: BreadthState) => void; picked: BreadthState | null;
  /** So sánh khối lượng cùng mốc (chỉ khi cùng phiên với số trên thẻ) */
  liq: MarketSessionLiquidity["compare"];
  /** Thay đổi 5 phiên của tỷ lệ mã trên MA50 (độ rộng, phiên đã đóng) */
  momentum: { d5: number | null; day: string | null };
}) {
  const kind = d.trend.kind;
  const range = s.h != null && s.l != null && s.h > s.l && s.value != null ? (s.value - s.l) / (s.h - s.l) : null;
  const refPos = s.h != null && s.l != null && s.h > s.l && s.ref != null ? (s.ref - s.l) / (s.h - s.l) : null;
  const ohlc = (k: string, v: number | null, cls = "text-fg") => (
    <><dt className="text-muted">{k}</dt><dd className={cx("m-0 text-right font-medium", cls)}>{v == null ? <Skeleton className="ml-auto h-4 w-14" /> : fmtPrice(v)}</dd></>
  );
  return (
    <section aria-label={`Tổng quan ${name}`}
      className="grid grid-cols-1 gap-5 rounded-xl border border-line bg-surface p-4 sm:max-wide:grid-cols-2 sm:max-wide:p-5 wide:grid-cols-[minmax(0,25fr)_minmax(0,19fr)_minmax(0,19fr)_minmax(0,24fr)_minmax(0,19fr)] wide:gap-0 wide:divide-x wide:divide-line">
      <Cell label={<>{name}<DataTag scope={scope} shared /></>} className="sm:max-wide:col-span-2">
        <div className="flex flex-wrap items-end gap-x-3 gap-y-1">
          <Flash value={s.value}>
            <span className="text-[36px] leading-none font-bold tracking-tight text-fg tabular-nums sm:text-[40px]">{fmtPrice(s.value)}</span>
          </Flash>
          <span className={cx("mb-0.5 flex flex-col text-[15px] leading-tight font-semibold tabular-nums", tone(s.change))}>
            <span>{fmtChange(s.change)}</span>
            <span>{fmtChangePct(s.change_pct)}</span>
          </span>
          {s.points.length > 1 && <Spark values={s.points} base={s.ref} className="mb-1 ml-auto h-9 w-28 sm:max-wide:ml-3 sm:max-wide:w-40" tone={tone(s.change)} />}
        </div>
      </Cell>
      <Cell label="Trong ngày">
        <dl className="m-0 grid grid-cols-[auto_1fr_auto_1fr] gap-x-3 gap-y-1 text-sm tabular-nums">
          {ohlc("Mở", s.o)}{ohlc("TC", s.ref, "text-ref")}{ohlc("Cao", s.h)}{ohlc("Thấp", s.l)}
        </dl>
        <div className="relative mt-1 h-2 rounded-full bg-raised" role="img"
          aria-label={range != null ? `Điểm hiện tại ở ${Math.round(range * 100)}% biên độ ngày, từ thấp nhất tới cao nhất` : "Chưa có biên độ ngày"}>
          {range != null && <span className={cx("absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-surface", tone(s.change).replace("text-", "bg-"))} style={{ left: `${range * 100}%` }} />}
          {refPos != null && refPos >= 0 && refPos <= 1 && <span className="absolute top-[-3px] h-3.5 w-0.5 rounded bg-ref" style={{ left: `${refPos * 100}%` }} />}
        </div>
      </Cell>
      <Cell label="Thanh khoản" help={<HelpTip term="Thanh khoản">Giá trị giao dịch của cả chỉ số. Trong phiên là số cộng dồn tới thời điểm hiện tại{s.value_kind === "estimated" ? "; số ước tính từ giá và khối lượng khớp, chưa gồm thỏa thuận" : ""}. “So TB20 cùng giờ”: khối lượng khớp của VN-Index cộng dồn từ 09:15 tới khung 5 phút đã đủ gần nhất, chia cho trung bình của 20 phiên trước tại cùng mốc giờ (không so với tổng cả ngày). Hệ số ×TB{d.volume_ma_period} (phiên đã đóng) so khối lượng cả phiên với trung bình {d.volume_ma_period} phiên trước.</HelpTip>}>
        <div className="text-[22px] leading-tight font-semibold text-fg tabular-nums">{s.value_vnd == null ? <span className="text-base font-normal text-muted">Chưa có số</span> : fmtVndWords(s.value_vnd)}</div>
        <div className="flex flex-wrap gap-x-2.5 gap-y-0.5 text-[13px] text-muted">
          <span>KL <span className="text-fg-2 tabular-nums">{fmtShares(s.volume)}</span></span>
          {s.vol_ratio != null && <span className={cx("tabular-nums", s.vol_ratio >= 1 ? "text-fg" : "text-fg-2")}>×{fmtRatio(s.vol_ratio)} TB{d.volume_ma_period}</span>}
          {s.value_kind === "estimated" && <span className="text-xs">ước tính</span>}
        </div>
        {liq?.ratio_pct != null && (
          <div className="text-[13px] text-muted tabular-nums" title={`Khối lượng tới ${liq.until} so với trung bình ${liq.avg_sessions} phiên tại cùng mốc: ${fmtVsBase(liq.ratio_pct, liq.avg_change_pct, `TB${liq.avg_sessions}`)}`}>
            KL đạt <span className="font-semibold text-fg">{fmtDec1(liq.ratio_pct)}%</span> TB{liq.avg_sessions} cùng giờ,{" "}
            <span className={cx("font-medium", liq.ratio_pct >= 110 ? "text-pos" : liq.ratio_pct <= 90 ? "text-notice-warn" : "text-fg-2")}>{fmtVsDiff(liq.avg_change_pct ?? Math.round((liq.ratio_pct - 100) * 10) / 10)}</span>
            <span className="text-xs"> · tới {liq.until}</span>
          </div>
        )}
      </Cell>
      <Cell label="Độ rộng HOSE" help={<HelpTip term="Độ rộng HOSE">Số mã cổ phiếu HOSE theo trạng thái giá so với tham chiếu{s.breadth ? `, tổng ${fmtInt(STATE_ORDER.reduce((a, k) => a + s.breadth![k], 0))} mã có giá` : ""}. Tăng gồm cả mã trần, giảm gồm cả mã sàn; một mã chỉ thuộc một nhóm nên không cộng trùng. Trong phiên lấy từ luồng DNSE của sàn, sau phiên từ giá đóng cửa. Cùng cách đếm với phần nhận định.</HelpTip>}>
        {s.breadth ? <BreadthBar counts={s.breadth} onPick={s.breadth_listable ? pick : undefined} active={picked} />
          : <div className="flex flex-col gap-2"><Skeleton className="h-3" /><span className="text-[13px] text-muted">Chưa có số độ rộng của phiên này.</span></div>}
      </Cell>
      <Cell label="Xu hướng trung hạn" help={<HelpTip term="Xu hướng trung hạn">Theo quy tắc SMA{d.sma_periods[0]}/SMA{d.sma_periods[1]} tại phiên đã đóng {fmtDate(d.as_of)}. Biến động trong phiên ghi riêng bên dưới, không làm đổi xu hướng.</HelpTip>}>
        {kind ? (
          <>
            <span className={cx("text-[22px] leading-tight font-bold", kind === "uptrend" ? "text-pos" : kind === "downtrend" ? "text-neg" : "text-fg-2")}>{TREND[kind].label}</span>
            <span className="text-[13px] text-muted tabular-nums">{fmtInt(d.trend.sessions)} phiên · từ {fmtDateShort(d.trend.since)}</span>
          </>
        ) : <span className="text-sm text-muted">Chưa đủ dữ liệu</span>}
        {/* Thay "Hôm nay +x%" (trùng ô điểm số) bằng thay đổi gần đây của độ rộng MA50 khi có dữ liệu */}
        {kind && momentumOf(momentum.d5) && (
          <span className="text-[13px] text-fg-2" title={`Tỷ lệ mã HOSE trên MA50 so với 5 phiên trước (phiên ${fmtDateShort(momentum.day)}): ±${MOMENTUM_PP} điểm % trở lên là cải thiện / suy yếu`}>
            <span className={momentumOf(momentum.d5) === "up" ? "text-pos" : momentumOf(momentum.d5) === "down" ? "text-neg" : "text-fg-2"}>{MOMENTUM_LABEL[momentumOf(momentum.d5)!]}</span> trong 5 phiên
          </span>
        )}
      </Cell>
    </section>
  );
}

/** Danh sách mã theo nhóm độ rộng (bấm một nhóm ở thẻ Tổng quan). */
function BreadthList({ b, st, onClose }: { b: MarketBreadth; st: BreadthState; onClose: () => void }) {
  // "up" là tăng gồm trần, "down" là giảm gồm sàn (cùng định nghĩa với thanh độ rộng)
  const of = st === "up" ? ["up", "ceiling"] : st === "down" ? ["down", "floor"] : [st];
  const rows = b.stocks.filter((x) => x.ex === "HOSE" && of.includes(x.st)).sort((a, c) => c.val - a.val);
  const top = rows.slice(0, 40);
  return (
    <section aria-label={`Các mã ${STATE_META[st].label.toLowerCase()}`} className="flex flex-col gap-2.5 rounded-xl border border-line bg-surface p-4">
      <div className="flex items-center gap-2">
        <h2 className="m-0 text-[15px] font-semibold text-fg">Mã <span className={STATE_META[st].text}>{STATE_META[st].label.toLowerCase()}</span> trên HOSE</h2>
        <span className="text-[13px] text-muted tabular-nums">{fmtInt(rows.length)} mã · sắp theo GTGD{rows.length > top.length ? `, hiện ${fmtInt(top.length)} mã đầu` : ""}</span>
        <button type="button" onClick={onClose} aria-label="Đóng danh sách" className="ml-auto inline-flex size-9 cursor-pointer items-center justify-center rounded-lg text-muted hover:bg-raised hover:text-fg max-sm:size-11">
          <X aria-hidden="true" className="size-4" />
        </button>
      </div>
      {top.length ? (
        <ul className="m-0 grid list-none grid-cols-2 gap-x-4 gap-y-1 p-0 sm:grid-cols-4 wide:grid-cols-8">
          {top.map((x) => (
            <li key={x.s} className="flex items-baseline justify-between gap-2 text-[13px] tabular-nums">
              <SymbolButton symbol={x.s} />
              <span className={STATE_META[x.st].text}>{fmtChangePct(x.p)}</span>
            </li>
          ))}
        </ul>
      ) : <p className="m-0 text-sm text-muted">Không có mã nào trong nhóm này.</p>}
    </section>
  );
}

const PERF_RANGE: Record<string, RangeId> = { "20": "1M", "60": "3M", "120": "6M", ytd: "YTD", peak: "1Y" };

function Performance({ d, range, onRange }: { d: MarketOverview; range: RangeId; onRange: (r: RangeId) => void }) {
  const dd = d.drawdown;
  const items: { key: string; label: string; pct: number | null | undefined; note: string }[] = [
    ...d.returns.map((r) => ({ key: String(r.window), label: `${r.window} phiên`, pct: r.pct,
      note: r.pct == null ? "Chưa đủ dữ liệu" : `từ ${fmtPrice(r.from_close)} · ${fmtDateShort(r.from_date)}` })),
    ...(d.ytd ? [{ key: "ytd", label: "Từ đầu năm", pct: d.ytd.pct, note: d.ytd.pct == null ? "Chưa có năm trước" : `từ ${fmtPrice(d.ytd.from_close)} · ${fmtDateShort(d.ytd.from_date)}` }] : []),
    { key: "peak", label: `So với đỉnh ${dd.lookback} phiên`, pct: dd.pct, note: `đỉnh ${fmtPrice(dd.peak)} · ${fmtDateShort(dd.peak_date)}` },
  ];
  return (
    <section aria-label="Hiệu suất VN-Index" className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line wide:grid-cols-5">
      {items.map((x) => {
        const r = PERF_RANGE[x.key];
        const on = r === range && x.key !== "peak";
        return (
          <button key={x.key} type="button" onClick={() => onRange(r)} aria-pressed={on} title={`Xem biểu đồ khung ${r}`}
            className={cx("group relative flex min-w-0 cursor-pointer flex-col items-start gap-1 bg-surface px-4 py-3 text-left transition-colors duration-150 hover:bg-raised focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-pos",
              on && "bg-raised shadow-[inset_0_-2px_0_var(--color-pos)]", items.length % 2 === 1 && x.key === "peak" && "max-wide:col-span-2")}>
            <span className={cx("text-[13px]", on ? "font-medium text-fg" : "text-muted")}>{x.label}</span>
            <span className={cx("text-[22px] leading-tight font-bold tabular-nums", tone(x.pct))}>{fmtChangePct(x.pct)}</span>
            <span className="max-w-full truncate text-xs text-muted tabular-nums">{x.note}</span>
          </button>
        );
      })}
    </section>
  );
}

/** Thị trường và danh mục của tôi: hiệu suất trong phiên của tài khoản Đầu tư giả lập so với VN-Index, số mã theo dõi tăng / giảm. */
function MarketVsMine({ indexPct, day, b, scope, onHide }: { indexPct: number | null; day: string; b: MarketBreadth | null; scope: DataScope | null; onHide: () => void }) {
  const [paper, setPaper] = useState<PaperOverview | null | "error">(null);
  const [watched, setWatched] = useState<string[] | null | "error">(null);
  useEffect(() => {
    const ac = new AbortController();
    getPaper(ac.signal).then(setPaper).catch(() => { if (!ac.signal.aborted) setPaper("error"); });
    getWatchedSymbols(ac.signal).then((r) => setWatched(r.symbols)).catch(() => { if (!ac.signal.aborted) setWatched("error"); });
    return () => ac.abort();
  }, []);
  const p = paper && paper !== "error" ? paper : null;
  const mine = p && p.day_session === day ? p.day_pnl_pct : null;
  const spread = mine != null && indexPct != null ? mine - indexPct : null;
  const w = Array.isArray(watched) && b ? b.stocks.filter((x) => watched.includes(x.s)) : null;
  const wUp = w?.filter((x) => x.p > 0).length ?? 0;
  const wDown = w?.filter((x) => x.p < 0).length ?? 0;
  return (
    <section aria-labelledby="mine-h" className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-xl border border-line bg-surface px-4 py-3">
      <h2 id="mine-h" className="m-0 flex items-center gap-2 text-[15px] font-semibold text-fg"><Briefcase aria-hidden="true" className="size-4 text-muted" />Thị trường và danh mục của tôi</h2>
      {paper === null ? <Skeleton className="h-5 w-64" /> : !p ? (
        <span className="text-[13px] text-muted">Chưa có tài khoản Đầu tư giả lập. <Link href="/dau-tu-gia-lap" className="text-pos no-underline hover:underline">Mở Đầu tư giả lập</Link></span>
      ) : (
        <span className="flex flex-wrap items-baseline gap-x-4 gap-y-1 text-[13px] tabular-nums">
          <span className="text-muted">Danh mục giả lập hôm nay <span className={cx("font-semibold", tone(mine))}>{mine == null ? "—" : fmtChangePct(mine)}</span></span>
          <span className="text-muted">VN-Index <span className={cx("font-semibold", tone(indexPct))}>{fmtChangePct(indexPct)}</span></span>
          <span className="text-muted">Chênh lệch <span className={cx("font-semibold", tone(spread))}>{spread == null ? "—" : `${fmtChange(spread)} điểm %`}</span></span>
          {mine == null && <span className="text-xs text-muted">Lãi lỗ trong phiên có khi danh mục có giá trực tiếp.</span>}
        </span>
      )}
      {w && w.length > 0 && (
        <span className="flex items-baseline gap-2 text-[13px] text-muted tabular-nums">
          Mã theo dõi <span className="font-semibold text-pos">{fmtInt(wUp)} tăng</span> / <span className="font-semibold text-neg">{fmtInt(wDown)} giảm</span>
          <DataTag scope={scope} />
        </span>
      )}
      <button type="button" onClick={onHide} className="ml-auto inline-flex h-8 cursor-pointer items-center rounded-lg px-2 text-xs text-muted hover:bg-raised hover:text-fg max-sm:h-11">Ẩn</button>
    </section>
  );
}

type Visit = { at: string; day: string; value: number; up: number | null; down: number | null; trend: string | null };

/** Thay đổi từ lần xem trước (lưu trong trình duyệt): chỉ hiện khi có lần xem trước và số đã khác. */
function SinceLastVisit({ prev, value, trend, up, down }: { prev: Visit; value: number | null; trend: string | null; up: number | null; down: number | null }) {
  if (value == null || prev.value === value) return null;
  const pts = value - prev.value;
  return (
    <div role="status" className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-line bg-surface px-4 py-2 text-[13px] text-fg-2">
      <History aria-hidden="true" className="size-4 text-muted" />
      <span className="text-muted">Từ lần xem trước ({fmtClockVN(prev.at)} {fmtDateShort(prev.day)}):</span>
      <span>VN-Index <span className={cx("font-semibold tabular-nums", tone(pts))}>{fmtChange(pts)} điểm</span></span>
      {up != null && down != null && prev.up != null && prev.down != null && (
        <span className="tabular-nums">Độ rộng {fmtInt(prev.up)}/{fmtInt(prev.down)} → <span className="text-pos">{fmtInt(up)}</span>/<span className="text-neg">{fmtInt(down)}</span></span>
      )}
      {trend && prev.trend && trend !== prev.trend && <span>Xu hướng đổi sang <span className="font-semibold text-fg">{trend}</span></span>}
    </div>
  );
}

export function MarketView({ data }: { data: MarketOverview }) {
  const m = useMarketData(data);
  const d = m.overview.data ?? data;
  const name = INDEX_NAME[d.symbol] ?? d.symbol;
  const card = m.live.data?.indices.find((c) => c.id === "VNINDEX");
  const today = m.daily.data?.indices.find((i) => i.id === "VNINDEX")?.candles.at(-1);
  const b = m.breadth.data;
  const hose = b?.scopes.HOSE;
  const snap = buildSnapshot(d, card, today ? { date: today.date, open: today.open, high: today.high, low: today.low } : undefined, {
    day: b?.session_day ?? null,
    counts: hose ? { ceiling: hose.ceiling, up: hose.up, unchanged: hose.unchanged, down: hose.down, floor: hose.floor } : null,
    value: b?.health?.value ?? null,
  });
  const state = feedState(m.live.data, m.live.error != null);
  const inSession = IN_SESSION.includes(state);
  const updated = m.updatedAt ?? (m.live.data ? new Date(m.live.data.as_of) : null);

  // Phiên hiện tại: ngày giao dịch của thanh chỉ số (server quyết theo lịch nghỉ); số của ngày sớm hơn là "Phiên trước"
  const currentDay = card?.points_day ?? m.live.data?.session_day ?? d.as_of;
  const scopeOf = (day: string | null | undefined): DataScope | null => (!day ? null : { kind: day < currentDay ? "prev" : "eod", day });
  // Số trong phiên: tươi, nghỉ trưa, hoặc trễ (nguồn chậm: giờ là của số cuối nhận được, không phải giờ hiện tại)
  const liveScope: DataScope | null = card && snap.source === "live" && (state === "live" || state === "lunch" || state === "delayed")
    ? { kind: state === "lunch" ? "lunch" : state === "delayed" ? "delayed" : "live", day: card.points_day,
        at: state === "delayed" ? (card.updated ?? updated) : updated } : null;
  const snapScope = liveScope ?? scopeOf(snap.day);
  const breadthScope = scopeOf(b?.session_day);
  const techScope = scopeOf(d.as_of);

  const [range, setRange] = useState<RangeId>("1Y");
  const [mode, setMode] = useState<ChartMode>("technical");
  const [highlight, setHighlight] = useState<LineId | null>(null);
  const [hidden, setHidden] = useState<ReadonlySet<SectionId>>(() => new Set());
  const [picked, setPicked] = useState<BreadthState | null>(null);
  const [prevVisit, setPrevVisit] = useState<Visit | null>(null);
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(SECTIONS_KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- đọc lựa chọn đã lưu một lần sau khi gắn
      if (raw) setHidden(new Set(JSON.parse(raw) as SectionId[]));
      const v = window.localStorage.getItem(PULSE_KEY);
      const pv = v ? (JSON.parse(v) as Visit) : null;
      // Chỉ nhắc khi lần xem trước cách đây từ 30 phút (mở lại trang ngay thì không lặp)
      if (pv && Date.now() - Date.parse(pv.at) >= 30 * 60_000) setPrevVisit(pv);
    } catch { /* bỏ qua */ }
  }, []);
  // Trong giờ giao dịch, người dùng chưa lưu cấu hình biểu đồ: mở khung trong phiên (một lần, khi biết trạng thái phiên)
  const sessionDefault = useRef(false);
  useEffect(() => {
    if (sessionDefault.current || state === "loading") return;
    sessionDefault.current = true;
    if (inSession && !hasSavedChart()) setRange("1D"); // eslint-disable-line react-hooks/set-state-in-effect -- mặc định theo phiên, một lần
  }, [state, inSession]);
  // Lưu ảnh chụp lần xem này cho "Từ lần xem trước" (ghi đè mỗi khi số đổi)
  const upCount = snap.breadth ? snap.breadth.up + snap.breadth.ceiling : null;
  const downCount = snap.breadth ? snap.breadth.down + snap.breadth.floor : null;
  const trendLabel = d.trend.kind ? TREND[d.trend.kind].label : null;
  useEffect(() => {
    if (snap.value == null || state === "loading") return;
    const v: Visit = { at: new Date().toISOString(), day: snap.day, value: snap.value, up: upCount, down: downCount, trend: trendLabel };
    try { window.localStorage.setItem(PULSE_KEY, JSON.stringify(v)); } catch { /* bỏ qua */ }
  }, [snap.value, snap.day, upCount, downCount, trendLabel, state]);

  const toggleSection = (s: SectionId) => {
    const next = new Set(hidden);
    if (next.has(s)) next.delete(s); else next.add(s);
    setHidden(next);
    try { window.localStorage.setItem(SECTIONS_KEY, JSON.stringify([...next])); } catch { /* bỏ qua */ }
  };
  const chooseHighlight = (l: LineId | null) => {
    setHighlight(l);
    if (l && mode !== "technical") setMode("technical");
    if (l && range === "1D") setRange("1Y");
  };

  const liveBar: LiveBar | null = useMemo(() => {
    if (!card || card.current_index == null || card.points_day <= d.as_of || !card.day_ohlc) return null;
    const o = card.day_ohlc;
    return { t: card.points_day, o: o.open, h: Math.max(o.high, card.current_index), l: Math.min(o.low, card.current_index), c: card.current_index };
  }, [card, d.as_of]);
  const ses = m.session.data;
  const liqNow = ses && ses.session_day === snap.day ? ses.liquidity.compare : null;
  const momentum = useMemo(() => ma50Change5(b?.history), [b]);

  const behind = card && card.points_day > d.as_of && state === "closed";
  const retryBreadth = () => void m.refresh();

  return (
    <QuickViewProvider breadth={b} scope={breadthScope}>
      <TabStatus kind="ok" text={`Dữ liệu đến ${fmtDate(snap.day)}`} />
      <main className={cx(MARKET_FONT_CLASS, "flex flex-col gap-3 pb-16 sm:gap-4")}>
        <header className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <div className="mr-auto flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1">
            <h1 className="m-0 text-2xl leading-tight font-bold text-fg sm:text-[26px]">{name}</h1>
            <span className="text-[15px] text-muted max-sm:hidden">Tổng quan thị trường</span>
            <span className="inline-flex items-center gap-2 text-[13px] text-fg-2" role="status">
              <span className="inline-flex items-center gap-1.5 font-medium"><span aria-hidden="true" className={cx("size-2 rounded-full", FEED_DOT[state])} />{FEED_LABEL[state]}</span>
              {updated && <span className="text-muted tabular-nums">· cập nhật {fmtClockVN(updated)}</span>}
            </span>
          </div>
          <button type="button" onClick={() => void m.refresh()} disabled={m.refreshing} aria-label="Làm mới số liệu"
            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-line-strong px-2.5 text-[13px] text-fg-2 transition-colors duration-150 hover:border-muted hover:text-fg disabled:cursor-wait disabled:opacity-60 max-sm:h-11">
            <RefreshCw aria-hidden="true" className={cx("size-4", m.refreshing && "motion-safe:animate-spin")} /><span className="max-sm:hidden">Làm mới</span>
          </button>
          <PulseButton />
          <SectionMenu hidden={hidden} toggle={toggleSection} />
        </header>

        {(behind || m.overview.error) && (
          <div role="status" className="flex items-start gap-2 rounded-lg border border-notice-warn/40 bg-notice-warn/10 px-3 py-2 text-[13px] text-pretty text-fg-2">
            <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-notice-warn" />
            <span>
              {behind && <>Phiên {fmtDateShort(card!.points_day)} đã đóng; phân tích kỹ thuật và số liệu toàn thị trường đang chờ cập nhật nên còn ở phiên {fmtDateShort(d.as_of)}. </>}
              {m.overview.error && <>Chưa làm mới được phân tích kỹ thuật, đang hiện bản lúc mở trang. Bấm Làm mới để thử lại.</>}
            </span>
          </div>
        )}
        {prevVisit && <SinceLastVisit prev={prevVisit} value={snap.value} trend={trendLabel} up={upCount} down={downCount} />}

        <SnapshotCard s={snap} d={d} scope={snapScope} name={name} pick={(st) => setPicked(picked === st ? null : st)} picked={picked}
          liq={liqNow} momentum={momentum} />
        {picked && b && snap.breadth_listable && <BreadthList b={b} st={picked} onClose={() => setPicked(null)} />}

        {/* Hàng biểu đồ: chiều cao do biểu đồ quyết; panel nhận định phủ đúng chiều cao đó ở màn rộng (cuộn trong panel khi dài) */}
        <div className="grid grid-cols-1 gap-3 sm:gap-4 wide:grid-cols-[minmax(0,68fr)_minmax(0,32fr)]">
          <MarketChart data={d} intraday={card ?? null} live={liveBar} tag={<DataTag scope={range === "1D" ? snapScope : liveBar ? snapScope : techScope} />}
            range={range} onRange={setRange} highlight={highlight} mode={mode} onMode={setMode} />
          <div className="relative min-w-0">
            <MarketInsights className="wide:absolute wide:inset-0" d={d} session={m.session} breadth={m.breadth}
              liveScope={liveScope} closedScope={breadthScope} techScope={techScope} highlight={highlight} onHighlight={chooseHighlight} onRetry={retryBreadth} momentum={momentum} />
          </div>
        </div>

        <Performance d={d} range={range} onRange={setRange} />
        {!hidden.has("portfolio") && <MarketVsMine indexPct={snap.change_pct} day={snap.day} b={b} scope={breadthScope} onHide={() => toggleSection("portfolio")} />}

        {/* Phân nhóm nhẹ: từ đây là số từng cổ phiếu của phiên đã đóng; nói rõ khi đó là phiên trước phiên đang giao dịch */}
        {breadthScope?.kind === "prev" && (
          <div className="flex items-center gap-3 pt-1 text-xs text-muted" role="note">
            <span className="h-px flex-1 bg-line" aria-hidden="true" />
            <span>Bản đồ nhiệt, tác động, ngành, sức khỏe: số cuối phiên {fmtDateShort(breadthScope.day)}, cập nhật sau giờ đóng cửa</span>
            <span className="h-px flex-1 bg-line" aria-hidden="true" />
          </div>
        )}
        {!hidden.has("movers") && (
          <div id="market-movers" className="scroll-mt-4"><Lazy minH={560}>
            {/* Cùng tỷ lệ cột với hàng Hiệu suất theo ngành, Thanh khoản bên dưới để khe giữa hai cột thẳng hàng; hai thẻ cao
                bằng nhau, bản đồ nhiệt giãn theo thẻ Tác động */}
            <div className="grid grid-cols-1 gap-3 sm:gap-4 wide:grid-cols-[minmax(0,60fr)_minmax(0,40fr)]">
              <MarketHeatmap breadth={m.breadth} scope={breadthScope} onRetry={retryBreadth} />
              <IndexContribution breadth={m.breadth} scope={breadthScope} onRetry={retryBreadth} />
            </div>
          </Lazy></div>
        )}
        {!hidden.has("flow") && (
          <Lazy minH={480}>
            {/* Hai thẻ cao bằng nhau, giữ nguyên khi mở mã của một ngành hay xem tất cả ngành: bảng ngành cuộn bên trong thẻ */}
            <div className="grid grid-cols-1 gap-3 sm:gap-4 wide:grid-cols-[minmax(0,60fr)_minmax(0,40fr)]">
              <SectorFlow breadth={m.breadth} scope={breadthScope} onRetry={retryBreadth} />
              <LiquidityPanel breadth={m.breadth} scope={breadthScope} session={m.session} liveScope={liveScope} onRetry={retryBreadth} />
            </div>
          </Lazy>
        )}
        {!hidden.has("advanced") && (
          <Lazy minH={360}>
            <MarketAdvanced breadth={m.breadth} d={d} scope={breadthScope} scopeOf={scopeOf} onRetry={retryBreadth} />
          </Lazy>
        )}
        <p className="m-0 flex flex-wrap items-center gap-x-1.5 text-xs text-muted">
          Paper2Pro mô tả trạng thái thị trường theo quy tắc cố định, không khuyến nghị mua bán.
          <Link href="/khoa-hoc" className="inline-flex items-center gap-0.5 text-fg-2 no-underline hover:text-fg">Học cách đọc các số này <ArrowRight aria-hidden="true" className="size-3" /></Link>
        </p>
      </main>
    </QuickViewProvider>
  );
}
