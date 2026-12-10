"use client";

// Trang Phương pháp Wyckoff (Wyckoff Workspace, 10/12/2026), hai khối:
// 1. `StockHeader`: thanh mã đầu trang gồm mã, sàn, tên công ty, giá, biến động (trái), khung thời gian (giữa), trạng
//    thái dữ liệu (Trực tiếp / Cuối phiên / Lịch sử / Tổng hợp), Chế độ Giải thích, nút Phân tích lại. Ô nhập mã, Theo
//    dõi nằm trên hàng tiêu đề trang (StockBar).
// 2. `IntelligencePanel` (tab Tổng quan): pha, xu hướng, chất lượng cấu trúc, sự kiện mới nhất; độ tin cậy, rủi ro cấu
//    trúc và Kết luận nhanh (trạng thái, ủng hộ, phản biện, cần theo dõi, vô hiệu). Mọi kết luận đọc từ `modelOf` (insight.ts).
// Mọi con số lấy từ API (`Analysis`, giá realtime qua QuoteContext); ô thiếu dữ liệu ghi "Chưa có dữ liệu", không điền số.
import { RefreshCw } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { TimeframeNav } from "@/components/layout/Header";
import { useHeaderQuote } from "@/components/layout/QuoteContext";
import { loadSymbols } from "@/components/search/SymbolSearch";
import { cx } from "@/components/ui/Card";
import { HelpTip } from "@/components/ui/HelpTip";
import { fmtDate, fmtPct2, fmtPrice } from "@/lib/format";
import type { Analysis, Level, SymbolItem } from "@/lib/types";
import { useFlash } from "@/lib/useFlash";
import {
  isMetric, METRIC_DEFS, modelOf, positionText, READING_NOTES, TONE_TEXT,
  type EvidenceItem, type Invalidation, type Metric, type MetricKey, type Unavailable,
} from "./insight";
import { LearnSwitch } from "./LearnMode";
import { headerQuote } from "./PriceChart";
import { useReanalyze } from "./useReanalyze";

/** Trạng thái dữ liệu: Trực tiếp khi có giá khớp realtime; Cuối phiên khi dữ liệu tới phiên gần nhất; quá 4 ngày là Lịch sử. */
function dataState(d: Analysis, live: boolean): { label: string; title: string; cls: string } {
  if (d.symbol === "DEMO") return { label: "Dữ liệu tổng hợp", title: "Mã DEMO dùng dữ liệu tổng hợp, không phải giá thật", cls: "border-line-strong text-muted" };
  if (live) return { label: "Trực tiếp", title: "Giá khớp realtime; phân tích vẫn dùng nến đã đóng", cls: "border-live/50 text-live" };
  const days = (Date.now() - new Date(`${d.as_of}T15:00:00+07:00`).getTime()) / 86_400_000;
  if (days <= 4) return { label: "Cuối phiên", title: `Dữ liệu tới phiên ${fmtDate(d.as_of)}, cập nhật sau giờ đóng cửa`, cls: "border-pos/40 text-pos" };
  return { label: "Lịch sử", title: `Dữ liệu dừng ở ${fmtDate(d.as_of)}, chưa có phiên mới hơn`, cls: "border-event/50 text-event" };
}

function MetricHelp({ k }: { k: MetricKey }) {
  const m = METRIC_DEFS[k];
  return (
    <HelpTip term={m.term}>
      <span className="block">{m.definition}</span>
      <span className="mt-1 block"><span className="text-fg">Nguồn: </span>{m.source}</span>
      <span className="mt-0.5 block"><span className="text-fg">Cách tính: </span>{m.method}</span>
      <span className="mt-0.5 block"><span className="text-fg">Đơn vị: </span>{m.unit}</span>
    </HelpTip>
  );
}

function Tile({ label, k, metric }: { label: string; k: MetricKey; metric: Metric | Unavailable }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5 rounded-lg bg-sunken px-3 py-2.5">
      <span className="flex items-center gap-1.5 text-xs text-muted">
        {label}
        <MetricHelp k={k} />
      </span>
      {isMetric(metric) ? (
        <>
          <span title={metric.hint} className={cx("text-base leading-snug font-semibold wrap-break-word sm:truncate", TONE_TEXT[metric.tone])}>{metric.value}</span>
          {metric.sub && <span title={metric.sub} className="truncate text-xs text-fg-2">{metric.sub}</span>}
          {metric.note && <span title={metric.note} className="truncate text-[11px] text-event">{metric.note}</span>}
        </>
      ) : (
        <>
          <span className="text-sm leading-snug font-medium text-faint">Không chấm</span>
          <span title={metric.na} className="line-clamp-2 text-xs text-muted">{metric.na}</span>
        </>
      )}
    </div>
  );
}

function Items({ items, mark, empty, max = 2 }: { items: EvidenceItem[]; mark: "pos" | "neg" | "event"; empty: string; max?: number }) {
  if (!items.length) return <p className="m-0 text-[13px] text-faint">{empty}</p>;
  const shown = items.slice(0, max);
  const sym = mark === "pos" ? "✓" : mark === "neg" ? "✕" : "○";
  return (
    <ul className="m-0 flex list-none flex-col gap-1 p-0">
      {shown.map((t) => (
        <li key={t.text} title={t.detail ?? undefined} className="flex gap-1.5 text-[13px] leading-snug text-fg-2">
          <span aria-hidden="true" className={cx("w-3 flex-none", mark === "pos" ? "text-pos" : mark === "neg" ? "text-neg" : "text-event")}>{sym}</span>
          <span className="min-w-0">{t.text}</span>
        </li>
      ))}
      {items.length > max && <li className="pl-4.5 text-xs text-muted">+{items.length - max} mục ở Báo cáo</li>}
    </ul>
  );
}

function QuickBlock({ title, dot, children, extra }: { title: string; dot: string; children: ReactNode; extra?: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <h4 className="m-0 flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.06em] text-muted uppercase">
        <span aria-hidden="true" className={cx("size-1.5 rounded-full", dot)} />
        {title}
        {extra}
      </h4>
      {children}
    </div>
  );
}

function LevelLine({ inv, confirm }: { inv: Invalidation | null; confirm: Level | null }) {
  if (!inv && !confirm) return <p className="m-0 text-[13px] text-faint">Engine chưa đặt mức xác nhận hay vô hiệu</p>;
  return (
    <div className="flex flex-col gap-1 text-[13px] leading-snug text-fg-2">
      {inv && (
        <span>
          {inv.triggered ? <span className="font-medium text-neg">Đã xảy ra: </span> : null}
          {inv.level.label} <span className="font-mono font-semibold text-fg tabular-nums">{fmtPrice(inv.level.price)}</span>
          <span className="block font-mono text-xs text-muted wrap-anywhere">{inv.level.condition}</span>
        </span>
      )}
      {confirm && (
        <span>
          <span className="text-pos">Xác nhận: </span>{confirm.label} <span className="font-mono font-semibold text-fg tabular-nums">{fmtPrice(confirm.price)}</span>
        </span>
      )}
    </div>
  );
}

/** Thanh điều khiển của Wyckoff Workspace: mã, giá, biến động, trạng thái dữ liệu, khung, Chế độ Giải thích, Phân tích lại. */
export function StockHeader({ data: d }: { data: Analysis }) {
  const live = useHeaderQuote();
  const q = live && live.symbol === d.symbol ? live : headerQuote(d, null);
  const flash = useFlash(q.price);
  const [info, setInfo] = useState<SymbolItem | null>(null);
  const { reanalyze, refreshing } = useReanalyze(d.symbol, d.timeframe);
  useEffect(() => {
    let alive = true;
    loadSymbols().then((all) => { if (alive) setInfo(all.find((x) => x.symbol === d.symbol) ?? null); }).catch(() => {});
    return () => { alive = false; };
  }, [d.symbol]);

  const flat = q.change != null && Math.abs(q.change) < 1e-9;
  const tone = q.change == null ? "text-fg" : flat ? "text-ref" : q.change > 0 ? "text-pos" : "text-neg";
  const state = dataState(d, q.badge.live);
  const name = info?.alias || info?.name;

  return (
    <section aria-labelledby="overview-h" className="rounded-[10px] border border-line bg-surface">
      {/* Ba cụm: trái mã và giá, giữa khung thời gian, phải trạng thái và nút. Màn hẹp xếp chồng, khung thời gian vẫn ở giữa */}
      <div className="flex flex-col gap-2.5 px-4 py-2.5 sm:px-5 wide:grid wide:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] wide:items-center wide:gap-x-6">
        <div className="flex min-w-0 flex-wrap items-center gap-x-6 gap-y-2">
          {/* Mã, sàn; dòng dưới là tên công ty */}
          <div className="flex min-w-0 flex-col gap-1">
            <div className="flex min-w-0 items-baseline gap-2">
              <h1 id="overview-h" className="m-0 font-mono text-[22px] leading-none font-bold tracking-tight">{d.symbol}</h1>
              {/* Sàn, tên công ty tải sau (`/api/symbols`): giữ chỗ cố định để dòng không nhảy */}
              <span aria-hidden={!info?.exchange} className={cx("h-[18px] flex-none rounded border border-line-strong px-1.5 font-mono text-[10px] leading-4 font-medium text-fg-2", !info?.exchange && "invisible")}>{info?.exchange ?? "HOSE"}</span>
            </div>
            <span title={info?.name ?? undefined} className="h-5 max-w-[16rem] truncate text-[13px] leading-5 text-fg-2">{name ?? (d.symbol === "DEMO" ? "Mã mẫu, dữ liệu tổng hợp" : "")}</span>
          </div>
          <div className="flex flex-col gap-1" role="group" aria-label={`Giá ${d.symbol}`}>
            <div className="flex flex-wrap items-baseline gap-x-2.5">
              <span key={flash.key} className={cx("rounded-md font-mono text-[26px] leading-none font-semibold tabular-nums", tone, flash.cls)}>{fmtPrice(q.price)}</span>
              {q.change != null && (
                <span className={cx("font-mono text-sm font-medium whitespace-nowrap tabular-nums", tone)}>
                  {q.change > 0 ? "+" : ""}{fmtPrice(q.change)} ({fmtPct2(q.changePct)})
                </span>
              )}
            </div>
            <span title={q.badge.title} className="text-xs whitespace-nowrap text-muted tabular-nums">{q.badge.text}</span>
          </div>
        </div>
        <div className="flex justify-center">
          <TimeframeNav symbol={d.symbol} tf={d.timeframe} />
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-muted wide:justify-end">
          <span title={`${state.title}. Dữ liệu đến ${fmtDate(d.as_of)}`} className={cx("inline-flex h-6 items-center gap-1.5 rounded-full border px-2.5 font-medium whitespace-nowrap", state.cls)}>
            <span aria-hidden="true" className={cx("size-1.5 rounded-full bg-current", q.badge.live && "motion-safe:animate-blink")} />
            {state.label}
          </span>
          <LearnSwitch />
          <button
            type="button"
            onClick={reanalyze}
            disabled={refreshing}
            className="inline-flex h-10 flex-none cursor-pointer items-center gap-1.5 rounded-lg border border-line-strong px-3 text-[13px] font-medium whitespace-nowrap text-fg transition-colors hover:border-muted disabled:cursor-progress disabled:opacity-60 wide:h-8"
          >
            <RefreshCw aria-hidden="true" className={cx("size-3.5", refreshing && "motion-safe:animate-spin")} strokeWidth={2} />
            {refreshing ? "Đang phân tích…" : "Phân tích lại"}
          </button>
        </div>
      </div>
    </section>
  );
}

/** Wyckoff Intelligence (tab Tổng quan dưới biểu đồ). Hàng 1: pha, xu hướng, chất lượng, sự kiện; hàng 2: tin cậy, rủi ro,
 *  Kết luận nhanh. */
export function IntelligencePanel({ data: d }: { data: Analysis }) {
  const position = positionText(d);
  const m = modelOf(d);
  return (
    <section aria-label="Wyckoff Intelligence" className="flex flex-col rounded-xl border border-line bg-surface">
      <div className="flex flex-col gap-2.5 px-4 py-3.5 sm:px-5">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <h2 className="m-0 text-xs font-semibold tracking-[0.12em] text-pos uppercase">Wyckoff Intelligence</h2>
          <span className="rounded-full border border-event/40 bg-event-soft px-2 py-px text-[10px] font-semibold tracking-wider text-event uppercase">Premium</span>
          <HelpTip term="Cách đọc các chỉ số" className="ml-0.5">
            {READING_NOTES.map((n) => (
              <span key={n.term} className="mt-1 block"><span className="font-medium text-fg">{n.term}: </span>{n.text}</span>
            ))}
          </HelpTip>
          {position && (
            <span className="ml-auto text-xs text-muted">
              Vị trí giá: <span className={cx("font-mono tabular-nums", TONE_TEXT[position.tone])}>{position.text}</span>
            </span>
          )}
        </div>
        <div className="grid grid-cols-2 gap-2 wide:grid-cols-4">
          <Tile label="Pha Wyckoff" k="phase" metric={m.metrics.phase} />
          <Tile label="Xu hướng" k="trend" metric={m.metrics.trend} />
          <Tile label="Chất lượng cấu trúc" k="quality" metric={m.metrics.quality} />
          <Tile label="Sự kiện mới nhất" k="event" metric={m.metrics.event} />
          {/* Hàng 2: tin cậy và rủi ro xếp chồng ở cột đầu (màn hẹp thì thành hai ô thường), Kết luận nhanh chiếm ba cột */}
          <div className="contents wide:flex wide:flex-col wide:gap-2 wide:[&>*]:flex-1">
            <Tile label="Độ tin cậy phân tích" k="confidence" metric={m.metrics.confidence} />
            <Tile label="Rủi ro cấu trúc" k="risk" metric={m.metrics.risk} />
          </div>
          <section aria-labelledby="quick-h" className="order-first col-span-2 flex min-w-0 flex-col gap-2.5 rounded-lg border border-line bg-sunken px-3.5 py-3 wide:order-none wide:col-span-3">
            <div className="flex flex-col gap-0.5">
              <h3 id="quick-h" className="m-0 text-[11px] font-semibold tracking-[0.06em] text-muted uppercase">Kết luận nhanh</h3>
              <p className="m-0 text-sm leading-snug font-medium text-fg">{m.state}</p>
            </div>
            <div className="grid grid-cols-1 gap-x-5 gap-y-2.5 sm:grid-cols-2 xl:grid-cols-4">
              <QuickBlock
                title="Đang ủng hộ"
                dot="bg-pos"
                extra={m.historical.length > 0 && (
                  <HelpTip term={`${m.historical.length} bằng chứng lịch sử`} className="normal-case">
                    Không tính là bằng chứng hiện tại:
                    {m.historical.map((h) => <span key={h.text} className="mt-1 block">· {h.text}{h.why ? ` (${h.why})` : ""}</span>)}
                  </HelpTip>
                )}
              >
                <Items items={m.support} mark="pos" empty="Chưa có bằng chứng hiện tại" />
              </QuickBlock>
              <QuickBlock title="Phản biện" dot="bg-neg"><Items items={m.counter} mark="neg" empty="Engine chưa ghi phản biện" /></QuickBlock>
              <QuickBlock title="Cần theo dõi" dot="bg-event"><Items items={m.watch} mark="event" empty="Không có điều kiện đang chờ" /></QuickBlock>
              <QuickBlock title={m.invalidation?.triggered ? "Đã vô hiệu" : "Vô hiệu khi"} dot="bg-neg"><LevelLine inv={m.invalidation} confirm={m.confirm} /></QuickBlock>
            </div>
          </section>
        </div>
      </div>
    </section>
  );
}
