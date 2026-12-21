"use client";

// Trang Phương pháp Wyckoff (Wyckoff Workspace, 10/12/2026), hai khối:
// 1. `StockHeader`: thanh mã một hàng (21/12/2026, chart-first): Theo dõi, mã, sàn, tên công ty, giá, biến động, một chip
//    trạng thái dữ liệu (Trực tiếp / Mất kết nối / Cuối phiên / Lịch sử / Tổng hợp); ô nhập mã, khung thời gian, Chế độ
//    Giải thích, Phân tích lại. Hàng tiêu đề trang (StockBar) ẩn trên trang này.
// 2. `IntelligencePanel` (tab Tổng quan): pha, xu hướng, chất lượng cấu trúc, sự kiện mới nhất; độ tin cậy, rủi ro cấu
//    trúc và Kết luận nhanh (trạng thái, ủng hộ, phản biện, cần theo dõi, vô hiệu). Mọi kết luận đọc từ `modelOf` (insight.ts).
// Mọi con số lấy từ API (`Analysis`, giá realtime qua QuoteContext); ô thiếu dữ liệu ghi "Chưa có dữ liệu", không điền số.
import { MessageCircleQuestion, MoreHorizontal, RefreshCw } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { SupportEntry } from "@/components/common/SupportEntry";
import { StatusPill, TickerForm, TimeframeNav } from "@/components/layout/Header";
import { useHeaderQuote, type HeaderQuote } from "@/components/layout/QuoteContext";
import { TradeButtons } from "@/components/portfolio/TradeButtons";
import { WatchToggle } from "@/components/watchlist/WatchButton";
import { loadSymbols } from "@/components/search/SymbolSearch";
import { cx } from "@/components/ui/Card";
import { HelpTip } from "@/components/ui/HelpTip";
import { fmtDate, fmtDateShort, fmtPct2, fmtPrice } from "@/lib/format";
import { openSupport } from "@/lib/support";
import type { Analysis, Level, SymbolItem } from "@/lib/types";
import { useFlash } from "@/lib/useFlash";
import {
  isMetric, METRIC_DEFS, modelOf, positionText, READING_NOTES, TONE_TEXT,
  type EvidenceItem, type Invalidation, type Metric, type MetricKey, type Unavailable,
} from "./insight";
import { LearnSwitch } from "./LearnMode";
import { headerQuote } from "./PriceChart";
import { useReanalyze } from "./useReanalyze";

/** Trạng thái dữ liệu, một chip duy nhất ở thanh mã (21/12/2026, gộp nhãn "Trực tiếp" của giá và pill trạng thái trước đây):
 *  Trực tiếp khi có giá khớp realtime; Mất kết nối khi realtime lỗi (giữ số cuối); câu của realtime khi chờ khớp, chờ đồng
 *  bộ; còn lại Cuối phiên (dữ liệu tới phiên gần nhất), Lịch sử (quá 4 ngày) hoặc Tổng hợp (DEMO), kèm ngày dữ liệu. */
/** `short`: bản cho màn dưới 400px (năm 2 chữ số), để chip không bị cắt mất ngày. */
function dataChip(d: Analysis, badge: HeaderQuote["badge"]): { text: string; short: string; title: string; cls: string; pulse: boolean } {
  if (badge.kind === "live") return { text: badge.text, short: badge.text, title: badge.title ?? "", cls: "border-live/50 text-live", pulse: true };
  if (badge.kind === "stale") return { text: badge.text, short: badge.text, title: badge.title ?? "", cls: "border-neg/50 text-neg", pulse: false };
  if (badge.kind === "note") return { text: badge.text, short: badge.text, title: badge.title ?? badge.text, cls: "border-line-strong text-muted", pulse: false };
  const date = fmtDate(d.as_of);
  const short = fmtDateShort(d.as_of, "1W");
  if (d.symbol === "DEMO") return { text: `Tổng hợp · ${date}`, short: `Tổng hợp · ${short}`, title: `Mã DEMO dùng dữ liệu tổng hợp, không phải giá thật; tới phiên ${date}`, cls: "border-line-strong text-muted", pulse: false };
  const days = (Date.now() - new Date(`${d.as_of}T15:00:00+07:00`).getTime()) / 86_400_000;
  if (days <= 4) return { text: `Cuối phiên · ${date}`, short: `Cuối phiên · ${short}`, title: `Dữ liệu tới phiên ${date}, cập nhật sau giờ đóng cửa`, cls: "border-pos/40 text-pos", pulse: false };
  return { text: `Lịch sử · ${date}`, short: `Lịch sử · ${short}`, title: `Dữ liệu dừng ở ${date}, chưa có phiên mới hơn`, cls: "border-event/50 text-event", pulse: false };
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
      {shown.map((t, i) => (
        <li key={`${i}-${t.text}`} title={t.detail ?? undefined} className="flex gap-1.5 text-[13px] leading-snug text-fg-2">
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

/** Menu Thêm của thanh mã ở điện thoại: Chế độ Giải thích, Phân tích lại, Góp ý (thay nút nổi Lắng Nghe), để thanh mã còn
 *  hai hàng. */
function MoreMenu({ refreshing, onReanalyze }: { refreshing: boolean; onReanalyze: () => void }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const id = useId();
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    const onDown = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open]);
  return (
    <div ref={box} className="relative flex-none sm:hidden">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        aria-label="Thêm tùy chọn"
        title="Thêm tùy chọn"
        onClick={() => setOpen((v) => !v)}
        className={cx("grid size-10 cursor-pointer place-items-center rounded-lg border border-line-strong text-fg-2 transition-colors hover:text-fg", open && "border-pos/60 text-pos")}
      >
        <MoreHorizontal aria-hidden="true" className="size-4" strokeWidth={2} />
      </button>
      {open && (
        <div id={id} role="group" aria-label="Tùy chọn trang" className="absolute top-12 right-0 z-40 flex w-60 flex-col gap-0.5 rounded-lg border border-line-strong bg-raised p-1 shadow-lg">
          <LearnSwitch menu />
          <button
            type="button"
            onClick={() => { setOpen(false); onReanalyze(); }}
            disabled={refreshing}
            className="flex h-11 cursor-pointer items-center gap-2 rounded-lg px-2.5 text-left text-[13px] font-medium text-fg-2 transition-colors hover:bg-surface disabled:cursor-progress disabled:opacity-60"
          >
            <RefreshCw aria-hidden="true" className={cx("size-3.5", refreshing && "motion-safe:animate-spin")} strokeWidth={2} />
            {refreshing ? "Đang phân tích…" : "Phân tích lại"}
          </button>
          <button
            type="button"
            onClick={() => { setOpen(false); openSupport(); }}
            className="support-entry flex h-11 cursor-pointer items-center gap-2 rounded-lg px-2.5 text-left text-[13px] font-medium text-fg-2 transition-colors hover:bg-surface"
          >
            <MessageCircleQuestion aria-hidden="true" className="size-3.5" strokeWidth={2} />
            Góp ý &amp; Hỏi đáp
          </button>
        </div>
      )}
    </div>
  );
}

/** Thanh mã của Wyckoff Workspace (21/12/2026, chart-first kiểu trading terminal): màn rộng một hàng cao 48px gồm Theo dõi,
 *  mã, sàn, tên công ty, giá, biến động, chip trạng thái dữ liệu (trái); ô nhập mã, khung thời gian, Chế độ Giải thích,
 *  Phân tích lại, Mua / Bán DNSE (phải). Màn hẹp hai hàng: mã và giá; ô mã, khung, menu Thêm. Thay cho hàng tiêu đề trang
 *  "Phương pháp Wyckoff" (ẩn bằng CSS, globals.css) nên ô mã, Theo dõi, pill trạng thái tải / lỗi nằm ở đây.
 *  Giá đọc từ QuoteContext do biểu đồ đặt (cùng lần hỏi realtime với nến đang hình thành). */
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
  const chip = dataChip(d, q.badge);
  const name = info?.alias || info?.name || (d.symbol === "DEMO" ? "Mã mẫu, dữ liệu tổng hợp" : "");

  return (
    <section aria-labelledby="overview-h" className="rounded-[10px] border border-line bg-surface">
      <div className="flex flex-col gap-2 px-3 py-2 wide:flex-row wide:items-center wide:gap-4 wide:py-1.5">
        {/* Trái: Theo dõi, mã, giá, trạng thái dữ liệu */}
        <div className="flex min-w-0 items-center gap-2.5 max-[400px]:gap-2 wide:flex-1 wide:gap-4">
          <WatchToggle symbol={d.symbol} compact className="-ml-1 size-10 max-[400px]:size-10 wide:size-8" />
          {/* Mã không co (màn 320px giá dài thì giá xuống dòng, không đè lên mã) */}
          <div className="flex flex-none flex-col wide:min-w-0 wide:flex-initial">
            <div className="flex min-w-0 items-center gap-1.5">
              <h1 id="overview-h" className="m-0 font-mono text-lg leading-6 font-bold tracking-tight">{d.symbol}</h1>
              {/* Sàn tải sau (`/api/symbols`): giữ chỗ cố định để dòng không nhảy; điện thoại không giữ chỗ khi mã không có sàn
                  (DEMO, chưa tải) để chip trạng thái dữ liệu đủ chỗ hiện ngày */}
              <span aria-hidden={!info?.exchange} className={cx("h-4 flex-none rounded border border-line-strong px-1 font-mono text-[9px] leading-[14px] font-medium text-fg-2", !info?.exchange && "invisible max-sm:hidden")}>{info?.exchange ?? "HOSE"}</span>
            </div>
            {/* Điện thoại bỏ tên công ty để giá và trạng thái dữ liệu không bị cắt */}
            <span title={info?.name ?? undefined} className="hidden h-4 max-w-[11rem] truncate text-[11px] leading-4 text-muted sm:block min-[1500px]:max-w-[16rem]">{name}</span>
          </div>
          {/* Giá và biến động; màn hẹp đẩy sang phải cùng hàng với mã */}
          <div role="group" aria-label={`Giá ${d.symbol}`} className="ml-auto flex min-w-0 flex-col items-end wide:ml-0 wide:flex-none wide:flex-row wide:items-baseline wide:gap-2.5">
            <div className="flex flex-wrap items-baseline justify-end gap-x-2">
              <span key={flash.key} className={cx("rounded-md font-mono text-[22px] leading-6 font-semibold tabular-nums", tone, flash.cls)}>{fmtPrice(q.price)}</span>
              {q.change != null && (
                <span className={cx("font-mono text-[13px] font-medium whitespace-nowrap tabular-nums", tone)}>
                  {q.change > 0 ? "+" : ""}{fmtPrice(q.change)} ({fmtPct2(q.changePct)})
                </span>
              )}
            </div>
            <span title={chip.title} className={cx("mt-0.5 inline-flex h-5 max-w-full items-center gap-1.5 rounded-full border px-2 text-[11px] font-medium whitespace-nowrap tabular-nums max-[400px]:gap-1 max-[400px]:px-1.5 wide:mt-0", chip.cls)}>
              <span aria-hidden="true" className={cx("size-1.5 flex-none rounded-full bg-current", chip.pulse && "motion-safe:animate-blink")} />
              <span className="truncate max-[400px]:hidden">{chip.text}</span>
              <span className="truncate min-[401px]:hidden">{chip.short}</span>
            </span>
          </div>
        </div>
        {/* Phải: ô mã, khung thời gian, Giải thích, Phân tích lại */}
        <div className="flex min-w-0 items-center gap-2 wide:flex-none">
          <StatusPill inline quietOk />
          <div className="min-w-0 flex-1 wide:flex-none">
            <TickerForm current={d.symbol} tf={d.timeframe} terminal inputId="ticker-ws" />
          </div>
          <TimeframeNav symbol={d.symbol} tf={d.timeframe} terminal />
          <div className="hidden items-center gap-2 sm:flex">
            <LearnSwitch terminal />
            <button
              type="button"
              onClick={reanalyze}
              disabled={refreshing}
              aria-label={refreshing ? "Đang phân tích" : "Phân tích lại"}
              title="Phân tích lại với dữ liệu mới nhất"
              className="inline-flex h-10 flex-none cursor-pointer items-center gap-1.5 rounded-lg border border-line-strong px-2.5 text-xs font-medium whitespace-nowrap text-fg transition-colors hover:border-muted disabled:cursor-progress disabled:opacity-60 wide:h-8 wide:px-2"
            >
              <RefreshCw aria-hidden="true" className={cx("size-3.5", refreshing && "motion-safe:animate-spin")} strokeWidth={2} />
              <span className="hidden min-[1500px]:inline">{refreshing ? "Đang phân tích…" : "Phân tích lại"}</span>
            </button>
          </div>
          {/* Góp ý gắn vào thanh mã thay cho nút nổi Lắng Nghe (SupportEntry ẩn nút nổi): nút nổi che nút ⋯, Mở rộng của
              biểu đồ, trục giá và menu xổ. Điện thoại mở từ menu Thêm; phần tử vẫn nằm trong trang để nút nổi ẩn */}
          <span className="hidden sm:contents">
            <SupportEntry className="h-10 w-10 justify-center px-0 wide:h-8 wide:w-8 wide:rounded-lg [&>span]:hidden" />
          </span>
          <MoreMenu refreshing={refreshing} onReanalyze={reanalyze} />
          <TradeButtons symbol={d.symbol} />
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
