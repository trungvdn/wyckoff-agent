"use client";

// Trang VN-Index (tab đầu của /thi-truong), đọc từ trên xuống như một câu chuyện; mỗi phần có tiêu đề là câu kết luận:
// 1. Thanh chỉ số: điểm, thay đổi, trạng thái phiên, xu hướng, liên kết tới từng phần; ghim dưới menu từ 1280px.
// 2. Chỉ số (IndexStory): VN-Index so với cổ phiếu trung vị, hoặc biểu đồ kỹ thuật (MarketChart) kèm Nhận định (SessionNotes).
// 3. Dải số của phiên (trong ngày, thanh khoản, độ rộng, mã trên SMA50), chỉ ở chế độ So với số đông.
// 4. Cổ phiếu (StockSwarm, đổi sang bản đồ nhiệt + tác động), Ngành (SectorRotation), Khối ngoại (ForeignFlow), Đợt giảm
//    (DrawdownCompare), Xu hướng (TrendOutlook: mốc giá, điều kiện, thanh khoản, lịch công bố).
// Mỗi thẻ ghi phiên của số liệu ("Trong phiên · 10:24", "Cuối ngày · 18/12", "Phiên trước · 17/12"): số trong phiên lấy từ
// thanh chỉ số (`/api/market/indices-intraday`), số toàn thị trường từ `/api/market/breadth` (phiên đã đóng), phân tích kỹ
// thuật từ `/api/market`. Chỉ hiện "Trong phiên" khi số liệu đang tươi; mỗi nguồn lỗi thì chỉ phần dùng nguồn đó báo lỗi.
import { ArrowRight, CircleAlert, Eye, History, RefreshCw, Sprout, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { TabStatus } from "@/components/layout/TabStatus";
import { cx } from "@/components/ui/Card";
import { HelpTip } from "@/components/ui/HelpTip";
import { Skeleton } from "@/components/ui/Skeleton";
import { getPulseSummary } from "@/lib/api";
import { fmtChange, fmtChangePct, fmtClockVN, fmtDate, fmtDateShort, fmtDec1, fmtHourMinute, fmtInt, fmtPrice, fmtRatio, fmtShares, fmtVndWords, fmtVsBase, fmtVsDiff } from "@/lib/format";
import type { PulseSummary } from "@/lib/games/pulse";
import { PULSE_GAME_HREF } from "@/lib/market";
import { MARKET_FONT_CLASS } from "@/lib/marketFont";
import { FEED_DOT, FEED_LABEL, feedState, type FeedState } from "@/lib/marketSession";
import type { BreadthState, MarketBreadth, MarketIndexCard, MarketOverview, MarketSessionLiquidity, MarketStructure } from "@/lib/types";
import { DrawdownCompare } from "./DrawdownCompare";
import { ForeignFlow } from "./ForeignFlow";
import { IndexStory, type StoryMode } from "./IndexStory";
import { hasSavedChart, MarketChart, type LiveBar, type RangeId } from "./MarketChart";
import { LiquidityPanel } from "./MarketFlow";
import { IndexContribution, MarketHeatmap } from "./MarketMovers";
import { BreadthBar, DataTag, PanelError, Segmented, STATE_META, STATE_ORDER, tone, type DataScope } from "./parts";
import { QuickViewProvider, SymbolButton } from "./QuickView";
import { SectorRotation } from "./SectorRotation";
import { SessionNotes } from "./SessionNotes";
import { StockSwarm } from "./StockSwarm";
import { TrendOutlook } from "./TrendOutlook";
import { INDEX_NAME, TREND } from "./trend";
import { useMarketData, type Load } from "./useMarketData";

type SectionId = "movers" | "flow" | "foreign" | "drawdown" | "trend";
const SECTION_LABEL: Record<SectionId, string> = {
  movers: "Cổ phiếu phía sau chỉ số", flow: "Ngành so với VN-Index", foreign: "Khối ngoại mua, bán",
  drawdown: "Các đợt giảm", trend: "Xu hướng, thanh khoản, lịch công bố",
};
const ANCHORS: { id: string; label: string; section?: SectionId }[] = [
  { id: "chi-so", label: "Chỉ số" }, { id: "co-phieu", label: "Cổ phiếu", section: "movers" }, { id: "nganh", label: "Ngành", section: "flow" },
  { id: "khoi-ngoai", label: "Khối ngoại", section: "foreign" },
  { id: "dot-giam", label: "Đợt giảm", section: "drawdown" }, { id: "xu-huong", label: "Xu hướng", section: "trend" },
];
const STORY_KEY = "p2p.market.story.v1";
const SECTIONS_KEY = "p2p.market.sections.v1";
const PULSE_KEY = "p2p.market.lastVisit.v1";
const IN_SESSION: FeedState[] = ["live", "lunch", "delayed"];

/** Nút Dự đoán phiên tới: một dòng trạng thái nhỏ. */
function PulseButton() {
  const [p, setP] = useState<PulseSummary | null>(null);
  useEffect(() => {
    const ac = new AbortController();
    getPulseSummary(ac.signal).then(setP).catch(() => setP(null));
    return () => ac.abort();
  }, []);
  const open = p?.status === "open";
  const note = !p ? null : open && !p.voted ? "Chưa gieo" : open ? "Đã gieo" : p.last?.status === "resolved" ? `+${fmtInt(p.last.seeds)} Hạt Mầm` : `Mở ${fmtHourMinute(p.opens_at)}`;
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

/** Liên kết tới từng phần của trang; phần đang đọc được đánh dấu theo vị trí cuộn. */
function SectionNav({ hidden }: { hidden: ReadonlySet<SectionId> }) {
  const [at, setAt] = useState("chi-so");
  const items = ANCHORS.filter((a) => !a.section || !hidden.has(a.section));
  const key = items.map((a) => a.id).join();
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) setAt(e.target.id); }, { rootMargin: "-30% 0px -65% 0px" });
    for (const id of key.split(",")) { const el = document.getElementById(id); if (el) io.observe(el); }
    return () => io.disconnect();
  }, [key]);
  return (
    <nav aria-label="Các phần của trang" className="flex gap-0.5 max-wide:hidden">
      {items.map((a) => (
        <a key={a.id} href={`#${a.id}`} aria-current={at === a.id ? "location" : undefined}
          onClick={(e) => {
            // Cuộn tại chỗ, không đổi URL: ba tab Thị trường giữ trạng thái theo đường dẫn (MarketTabShell)
            e.preventDefault();
            document.getElementById(a.id)?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
          }}
          className={cx("inline-flex h-9 items-center rounded-lg px-2 text-sm font-medium whitespace-nowrap no-underline min-[1500px]:px-3 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-pos", at === a.id ? "bg-raised text-fg" : "text-muted hover:text-fg")}>
          {a.label}
        </a>
      ))}
    </nav>
  );
}

/** Dải số của phiên, bốn ô: trong ngày, thanh khoản, độ rộng (bấm để xem mã), tỷ lệ mã trên SMA50. */
function SessionStrip({ s, d, scope, pick, picked, liq, structure, health, onRetry }: {
  s: Snapshot; d: MarketOverview; scope: DataScope | null;
  pick?: (st: BreadthState) => void; picked: BreadthState | null;
  /** So sánh khối lượng cùng mốc (chỉ khi cùng phiên với số trên thẻ) */
  liq: MarketSessionLiquidity["compare"];
  structure: Load<MarketStructure>; health: MarketBreadth["health"]; onRetry: () => void;
}) {
  const range = s.h != null && s.l != null && s.h > s.l && s.value != null ? (s.value - s.l) / (s.h - s.l) : null;
  const refPos = s.h != null && s.l != null && s.h > s.l && s.ref != null ? (s.ref - s.l) / (s.h - s.l) : null;
  const ohlc = (k: string, v: number | null, cls = "text-fg") => (
    <><dt className="text-muted">{k}</dt><dd className={cx("m-0 text-right font-medium", cls)}>{v == null ? <Skeleton className="ml-auto h-4 w-14" /> : fmtPrice(v)}</dd></>
  );
  const rank = structure.data?.breadth_rank ?? null;
  return (
    <section aria-label="Số liệu của phiên"
      className="grid grid-cols-1 gap-6 border-y border-line py-5 sm:max-wide:grid-cols-2 wide:grid-cols-4 wide:gap-0 wide:divide-x wide:divide-line">
      <Cell label={<>Trong ngày<DataTag scope={scope} shared /></>}>
        <dl className="m-0 grid grid-cols-[auto_1fr_auto_1fr] gap-x-3 gap-y-1 text-sm tabular-nums">
          {ohlc("Mở", s.o)}{ohlc("Tham chiếu", s.ref, "text-ref")}{ohlc("Cao", s.h)}{ohlc("Thấp", s.l)}
        </dl>
        <div className="relative mt-1.5 h-2 rounded-full bg-raised" role="img"
          aria-label={range != null ? `Điểm hiện tại ở ${Math.round(range * 100)}% biên độ ngày, từ thấp nhất tới cao nhất` : "Chưa có biên độ ngày"}>
          {range != null && <span className={cx("absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-bg", tone(s.change).replace("text-", "bg-"))} style={{ left: `${range * 100}%` }} />}
          {refPos != null && refPos >= 0 && refPos <= 1 && <span className="absolute top-[-3px] h-3.5 w-0.5 rounded bg-ref" style={{ left: `${refPos * 100}%` }} />}
        </div>
      </Cell>
      <Cell label="Thanh khoản" help={<HelpTip term="Thanh khoản">Giá trị giao dịch của cả chỉ số. Trong phiên là số cộng dồn tới thời điểm hiện tại{s.value_kind === "estimated" ? "; số ước tính từ giá và khối lượng khớp, chưa gồm thỏa thuận" : ""}. “So TB20 cùng giờ”: khối lượng khớp của VN-Index cộng dồn từ 09:15 tới khung 5 phút đã đủ gần nhất, chia cho trung bình của 20 phiên trước tại cùng mốc giờ (không so với tổng cả ngày). Hệ số ×TB{d.volume_ma_period} (phiên đã đóng) so khối lượng cả phiên với trung bình {d.volume_ma_period} phiên trước.</HelpTip>}>
        <div className="text-2xl leading-tight font-semibold tracking-tight text-fg tabular-nums">{s.value_vnd == null ? <span className="text-base font-normal tracking-normal text-muted">Chưa có số</span> : fmtVndWords(s.value_vnd)}</div>
        <div className="flex flex-wrap gap-x-2.5 gap-y-0.5 text-[13px] text-muted">
          <span>KL <span className="text-fg-2 tabular-nums">{fmtShares(s.volume)}</span></span>
          {s.vol_ratio != null && <span className={cx("tabular-nums", s.vol_ratio >= 1 ? "text-fg" : "text-fg-2")}>×{fmtRatio(s.vol_ratio)} TB{d.volume_ma_period}</span>}
          {s.value_kind === "estimated" && <span className="text-xs">ước tính</span>}
        </div>
        {liq?.ratio_pct != null && (
          <div className="text-[13px] text-muted tabular-nums" title={`Khối lượng tới ${liq.until} so với trung bình ${liq.avg_sessions} phiên tại cùng mốc: ${fmtVsBase(liq.ratio_pct, liq.avg_change_pct, `TB${liq.avg_sessions}`)}`}>
            KL đạt <span className="font-semibold text-fg">{fmtDec1(liq.ratio_pct)}%</span> TB{liq.avg_sessions} cùng giờ,{" "}
            <span className={cx("font-medium", liq.ratio_pct >= 110 ? "text-pos" : liq.ratio_pct <= 90 ? "text-notice-warn" : "text-fg-2")}>{fmtVsDiff(liq.avg_change_pct ?? Math.round((liq.ratio_pct - 100) * 10) / 10)}</span>
          </div>
        )}
      </Cell>
      <Cell label="Độ rộng HOSE" help={<HelpTip term="Độ rộng HOSE">Số mã cổ phiếu HOSE theo trạng thái giá so với tham chiếu{s.breadth ? `, tổng ${fmtInt(STATE_ORDER.reduce((a, k) => a + s.breadth![k], 0))} mã có giá` : ""}. Tăng gồm cả mã trần, giảm gồm cả mã sàn; một mã chỉ thuộc một nhóm nên không cộng trùng. Trong phiên lấy từ luồng DNSE của sàn, sau phiên từ giá đóng cửa. Cùng cách đếm với phần nhận định.</HelpTip>}>
        {s.breadth ? <BreadthBar counts={s.breadth} onPick={s.breadth_listable ? pick : undefined} active={picked} />
          : <div className="flex flex-col gap-2"><Skeleton className="h-3" /><span className="text-[13px] text-muted">Chưa có số độ rộng của phiên này.</span></div>}
      </Cell>
      <Cell label="Mã HOSE trên SMA50" help={<HelpTip term="Mã HOSE trên SMA50">Tỷ lệ mã có giá đóng cửa cao hơn trung bình 50 phiên của chính nó, tại phiên đã đóng {fmtDate(structure.data?.session_day)}. Đỉnh, đáy tính trên 250 phiên.</HelpTip>}>
        {rank ? (
          <>
            <div className="text-2xl leading-tight font-semibold tracking-tight text-fg tabular-nums">{fmtDec1(rank.above50)}%</div>
            <div className="text-[13px] text-muted tabular-nums">Thấp hơn {fmtDec1(rank.lower_than_pct)}% số phiên trong {fmtInt(rank.sessions)} phiên trước</div>
            {health && <div className="text-[13px] text-muted tabular-nums"><span className="font-medium text-fg">{fmtInt(health.new_lows.length)}</span> mã ở đáy {health.high_low_sessions} phiên, <span className="font-medium text-fg">{fmtInt(health.new_highs.length)}</span> mã ở đỉnh</div>}
          </>
        ) : structure.loading ? <><Skeleton className="h-[30px] w-24" /><Skeleton className="h-4 w-48" /><Skeleton className="h-4 w-44" /></>
          : structure.error && !structure.data ? <PanelError compact message={structure.error} onRetry={onRetry} />
          : <span className="text-sm text-muted">Chưa đủ lịch sử giá để tính.</span>}
      </Cell>
    </section>
  );
}

/** Câu kết luận trên biểu đồ kỹ thuật: xu hướng theo quy tắc SMA và vị trí của giá đóng cửa so với hai đường. */
function trendTitle(d: MarketOverview): string {
  const { kind, sessions, sma_fast, sma_slow } = d.trend;
  if (!kind || sma_fast == null || sma_slow == null) return "Chưa đủ lịch sử giá để xác định xu hướng";
  const [f, s] = d.sma_periods.map((p) => `SMA${p}`);
  const [above, over] = [d.close > sma_fast, d.close > sma_slow];
  const where = above === over ? `nằm ${above ? "trên" : "dưới"} cả ${f} và ${s}` : above ? `trên ${f} nhưng dưới ${s}` : `trên ${s} nhưng dưới ${f}`;
  return `${TREND[kind].label} đã ${fmtInt(sessions)} phiên, chỉ số ${where}`;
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
  const [story, setStory] = useState<StoryMode>("compare");
  const [stockView, setStockView] = useState<"swarm" | "map">("swarm");
  const [hidden, setHidden] = useState<ReadonlySet<SectionId>>(() => new Set());
  const [picked, setPicked] = useState<BreadthState | null>(null);
  const [prevVisit, setPrevVisit] = useState<Visit | null>(null);
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(SECTIONS_KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- đọc lựa chọn đã lưu một lần sau khi gắn
      if (raw) setHidden(new Set(JSON.parse(raw) as SectionId[]));
      if (window.localStorage.getItem(STORY_KEY) === "technical") setStory("technical");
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
  const openMap = () => {
    if (hidden.has("movers")) toggleSection("movers");
    setStockView("map");
    window.requestAnimationFrame(() => document.getElementById("co-phieu")?.scrollIntoView());
  };
  const chooseStory = (m: StoryMode) => {
    setStory(m);
    try { window.localStorage.setItem(STORY_KEY, m); } catch { /* bỏ qua */ }
  };

  const liveBar: LiveBar | null = useMemo(() => {
    if (!card || card.current_index == null || card.points_day <= d.as_of || !card.day_ohlc) return null;
    const o = card.day_ohlc;
    return { t: card.points_day, o: o.open, h: Math.max(o.high, card.current_index), l: Math.min(o.low, card.current_index), c: card.current_index, v: card.total_volume };
  }, [card, d.as_of]);
  const ses = m.session.data;
  const liqNow = ses && ses.session_day === snap.day ? ses.liquidity.compare : null;

  const behind = card && card.points_day > d.as_of && state === "closed";
  const retryBreadth = () => void m.refresh();

  const structureScope = scopeOf(m.structure.data?.session_day);

  return (
    <QuickViewProvider breadth={b} scope={breadthScope}>
      <TabStatus kind="ok" text={`Dữ liệu đến ${fmtDate(snap.day)}`} />
      <main className={cx(MARKET_FONT_CLASS, "flex flex-col gap-4 pb-16")}>
        {/* Thanh chỉ số: số trong phiên tự cập nhật, ghim dưới menu (104px) khi cuộn ở màn rộng */}
        <header className="z-20 -mx-4 -mt-5 flex min-h-[60px] flex-wrap items-center gap-x-4 gap-y-2 border-b border-line bg-bg px-4 py-2.5 sm:-mx-6 sm:-mt-6 sm:px-6 xl:sticky xl:top-26">
          <div className="mr-auto flex min-w-0 flex-wrap items-baseline gap-x-3.5 gap-y-1">
            <h1 className="m-0 text-base font-semibold text-fg">{name}</h1>
            <Flash value={snap.value}><span className="text-[26px] leading-none font-bold tracking-tight text-fg tabular-nums">{fmtPrice(snap.value)}</span></Flash>
            <span className={cx("text-[15px] font-semibold whitespace-nowrap tabular-nums", tone(snap.change))}>{fmtChange(snap.change)} ({fmtChangePct(snap.change_pct)})</span>
            <span className="inline-flex items-center gap-1.5 text-[13px] whitespace-nowrap text-fg-2" role="status">
              <span aria-hidden="true" className={cx("size-2 rounded-full", FEED_DOT[state])} />{FEED_LABEL[state]}
              {updated && <span className="text-muted tabular-nums">{fmtClockVN(updated)}</span>}
            </span>
          </div>
          <SectionNav hidden={hidden} />
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => void m.refresh()} disabled={m.refreshing} aria-label="Làm mới số liệu" title="Làm mới số liệu"
              className="inline-flex size-9 cursor-pointer items-center justify-center rounded-lg border border-line-strong text-fg-2 transition-colors duration-150 hover:border-muted hover:text-fg disabled:cursor-wait disabled:opacity-60 max-sm:size-11">
              <RefreshCw aria-hidden="true" className={cx("size-4", m.refreshing && "motion-safe:animate-spin")} />
            </button>
            <PulseButton />
            <SectionMenu hidden={hidden} toggle={toggleSection} />
          </div>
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

        <IndexStory structure={m.structure} mode={story} onMode={chooseStory} tag={<DataTag scope={structureScope} />} onRetry={retryBreadth}
          technical={(switcher) => (
            <div className="flex flex-col">
              <MarketChart data={d} intraday={card ?? null} live={liveBar} loading={m.live.data == null && m.live.error == null} onRetry={retryBreadth}
                range={range} onRange={setRange} title={trendTitle(d)} tag={<DataTag scope={techScope} />} aside={switcher} />
              <SessionNotes session={m.session} breadth={m.breadth} closedScope={breadthScope} onRetry={retryBreadth} onOpenMap={openMap} />
            </div>
          )} />

        {story === "compare" && <SessionStrip s={snap} d={d} scope={snapScope} pick={(st) => setPicked(picked === st ? null : st)} picked={picked}
          liq={liqNow} structure={m.structure} health={b?.health ?? null} onRetry={retryBreadth} />}
        {story === "compare" && picked && b && snap.breadth_listable && <BreadthList b={b} st={picked} onClose={() => setPicked(null)} />}

        {!hidden.has("movers") && (
          <StockSwarm breadth={m.breadth} structure={m.structure.data} tag={<DataTag scope={breadthScope} />} onRetry={retryBreadth} view={stockView}
            viewSwitch={<Segmented label="Kiểu xem cổ phiếu" value={stockView} onChange={setStockView} options={[{ id: "swarm", label: "Phân bố" }, { id: "map", label: "Bản đồ nhiệt" }]} />}
            alt={
              <div className="grid grid-cols-1 gap-3 sm:gap-4 wide:grid-cols-[minmax(0,60fr)_minmax(0,40fr)]">
                <MarketHeatmap breadth={m.breadth} scope={breadthScope} onRetry={retryBreadth} />
                <IndexContribution breadth={m.breadth} scope={breadthScope} onRetry={retryBreadth} />
              </div>
            } />
        )}
        {!hidden.has("flow") && (
          <SectorRotation structure={m.structure} breadth={b} tag={<DataTag scope={structureScope} />} onRetry={retryBreadth} />
        )}
        {!hidden.has("foreign") && <ForeignFlow foreign={m.foreign} tag={<DataTag scope={scopeOf(m.foreign.data?.session_day)} />} onRetry={retryBreadth} />}
        {!hidden.has("drawdown") && <DrawdownCompare structure={m.structure} onRetry={retryBreadth} />}
        {!hidden.has("trend") && (
          <TrendOutlook d={d} now={snap.value ?? d.close} tag={<DataTag scope={techScope} />}
            liquidity={<LiquidityPanel breadth={m.breadth} scope={breadthScope} session={m.session} liveScope={liveScope} onRetry={retryBreadth} />} />
        )}
        <p className="m-0 flex flex-wrap items-center gap-x-1.5 pt-6 text-xs text-muted">
          Paper2Pro mô tả trạng thái thị trường theo quy tắc cố định, không khuyến nghị mua bán.
          <Link href="/khoa-hoc" className="inline-flex items-center gap-0.5 text-fg-2 no-underline hover:text-fg">Học cách đọc các số này <ArrowRight aria-hidden="true" className="size-3" /></Link>
        </p>
      </main>
    </QuickViewProvider>
  );
}
