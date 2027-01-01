"use client";

// Tab Tổng quan của trang Phân tích cơ bản (docs/financials.md#tổng-quan): thanh mã; câu chuyện 12 tháng cạnh ba hình chung trục
// quý; tách ROE; lợi nhuận so với tiền thật; giới thiệu Định giá ngược; dấu hiệu cần đọc kỹ; định giá và giao dịch. Số và câu
// nhận xét do server tính (`/summary`, khối `brief` của `/financials`); giao diện chỉ định dạng và đổi số sang tọa độ vẽ.
import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { Fragment, useEffect, useState } from "react";
import { Metric } from "@/components/paper/Metric";
import { cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { getStockSummary } from "@/lib/api";
import { dayTone } from "@/lib/dayTone";
import {
  fmtCompactShares, fmtCompactVnd, fmtDate, fmtDateTime, fmtDec2, fmtInt, fmtMoney, fmtPct2, fmtPrice, fmtSignedDec2, fmtTy, fmtVolume, fmtWeight,
} from "@/lib/format";
import { DEMO_SYMBOL, fundamentalHref } from "@/lib/market";
import type { FinancialBrief, FinancialSignal, Financials, StockSummary } from "@/lib/types";
import { metricText } from "./reports/HealthTab";
import { ImpliedTeaser, type useImpliedGrowth } from "./ImpliedGrowthPanel";
import { ChartLesson, LessonChip } from "./LessonDrawer";
import { TrendPanels } from "./TrendPanels";

export type OverviewTarget = "ket-qua-kinh-doanh" | "can-doi-ke-toan" | "luu-chuyen-tien-te" | "suc-khoe" | "dinh-gia-nguoc";

/** Kết quả đã tải theo mã: qua lại giữa các tab không hỏi lại API trong 5 phút. */
const cache = new Map<string, { at: number; s: StockSummary }>();
const TTL_MS = 5 * 60_000;

export function useSummary(symbol: string) {
  const [state, setState] = useState<{ data: StockSummary | null; error: string | null }>(
    () => ({ data: cache.get(symbol)?.s ?? null, error: null }));
  const [prev, setPrev] = useState(symbol);
  if (prev !== symbol) {
    setPrev(symbol);
    const hit = cache.get(symbol);
    setState((st) => ({ data: hit?.s ?? st.data, error: null }));   // chưa có thì giữ số mã cũ, làm mờ
  }
  useEffect(() => {
    const hit = cache.get(symbol);
    if (hit && Date.now() - hit.at < TTL_MS) return;
    const ctl = new AbortController();
    getStockSummary(symbol, ctl.signal)
      .then((s) => { cache.set(symbol, { at: Date.now(), s }); setState({ data: s, error: null }); })
      .catch((e: unknown) => {
        if (ctl.signal.aborted) return;
        setState({ data: null, error: e instanceof Error ? e.message : "Không tải được thông tin mã." });
      });
    return () => ctl.abort();
  }, [symbol]);
  return state;
}

const tone = (x: number | null | undefined) => (x == null || x === 0 ? "text-ref" : x > 0 ? "text-pos" : "text-neg");

/** Kỳ báo cáo dạng hiển thị: "2026-Q3" -> "Q3/2026", "2025" -> "Năm 2025". */
export function periodText(p: string): string {
  const m = /^(\d{4})-Q(\d)$/.exec(p);
  if (m) return `Q${m[2]}/${m[1]}`;
  return /^\d{4}$/.test(p) ? `Năm ${p}` : p;
}

/** Thanh mã của trang Phân tích cơ bản: mã, sàn, tên, ngành; giá, biến động và thời điểm dữ liệu (đóng cửa phiên nào, báo cáo tới
 *  kỳ nào); bốn chỉ số định giá; bên phải là các nút. Mỗi nhóm giữ đủ chữ, thiếu chỗ thì cả nhóm xuống hàng nên không cắt số
 *  hay đè nhau (kể cả khi admin có thêm nút Mua, Bán). */
export function StockHeader({ symbol, summary: s, error, report, watch, aside }: {
  symbol: string; summary: StockSummary | null; error: string | null;
  /** Kỳ báo cáo tài chính gần nhất (nhãn "Q3/2026"), null khi chưa có hoặc đang tải */
  report: string | null;
  /** Nút Theo dõi cạnh mã */
  watch: React.ReactNode;
  /** Chuyển mục con, ô mã, Mua / Bán: dựng ở FundamentalView để header không phụ thuộc layout */
  aside: React.ReactNode;
}) {
  const stale = s != null && s.symbol !== symbol;
  const metrics = [
    { k: "Vốn hóa", v: fmtCompactVnd(s?.market_cap, true) },
    { k: "P/E", v: fmtDec2(s?.pe) },
    { k: "P/B", v: fmtDec2(s?.pb) },
    { k: "EPS 12 tháng", v: s?.eps_ttm == null ? "—" : fmtMoney(s.eps_ttm) },
  ];
  const company = [s?.name, s?.industry].filter(Boolean).join(" · ");
  return (
    <section aria-labelledby="fa-symbol" className="flex flex-wrap items-center gap-x-9 gap-y-3.5 pt-1 pb-2">
      <div className={cx("min-w-0 transition-opacity duration-150", stale && "opacity-60")}>
        <div className="flex items-center gap-2">
          <h1 id="fa-symbol" className="m-0 text-[26px] leading-8 font-bold tracking-tight text-fg">{symbol}</h1>
          {s?.exchange && <span className="rounded border border-line-strong px-1.5 text-[11px] leading-4.5 font-medium text-fg-2">{s.exchange}</span>}
          {watch}
        </div>
        <span title={company || undefined} className="block min-h-5 max-w-60 truncate text-[13px] leading-5 text-muted">{company}</span>
      </div>
      {error ? <p role="alert" className="m-0 text-sm text-neg">Không tải được giá: {error}</p>
        : s == null ? <span aria-hidden="true" className="flex flex-col gap-1"><Skeleton className="h-8 w-48" /><Skeleton className="h-5 w-56" /></span>
          : (
            <div role="group" aria-label={`Giá ${symbol}`} className={cx("tabular-nums transition-opacity duration-150", stale && "opacity-60")}>
              <span className="flex flex-wrap items-baseline gap-x-2.5 whitespace-nowrap">
                <span className={cx("text-[26px] leading-8 font-semibold", dayTone(s.change, s.day_state))}>{fmtPrice(s.price)}</span>
                <span className={cx("text-[15px] font-medium", dayTone(s.change, s.day_state))}>{fmtSignedDec2(s.change)} ({fmtPct2(s.change_pct)})</span>
              </span>
              <span className="block text-[13px] leading-5 text-muted">Đóng cửa {fmtDate(s.as_of)}{report && <> · Báo cáo {report}</>}</span>
            </div>
          )}
      <dl aria-label="Định giá" className={cx("m-0 flex flex-wrap gap-x-7 gap-y-2 max-sm:grid max-sm:w-full max-sm:grid-cols-2 min-[400px]:max-sm:grid-cols-4 min-[400px]:max-sm:gap-x-3", stale && "opacity-60")}>
        {metrics.map((m) => (
          <div key={m.k}>
            <dt className="text-xs whitespace-nowrap text-muted">{m.k}</dt>
            <dd className="m-0 text-[15px] leading-6 font-semibold whitespace-nowrap text-fg tabular-nums">{s == null ? <Skeleton className="mt-1 h-4 w-14" /> : m.v}</dd>
          </div>
        ))}
      </dl>
      <div className="flex flex-wrap items-center gap-2 max-sm:w-full lg:ml-auto">{aside}</div>
    </section>
  );
}

/** Nguồn và thời điểm dữ liệu ở cuối mỗi tab: giá đóng cửa phiên nào, báo cáo tài chính tới kỳ nào, nguồn, lúc tải. */
export function DataSources({ symbol, summary: s, financials: f, note }: {
  symbol: string; summary: StockSummary | null; financials: Financials | null;
  /** Câu riêng của tab (cách đọc số), đặt trước dòng nguồn */
  note?: React.ReactNode;
}) {
  const demo = symbol === "DEMO";
  const last = f?.periods?.length ? f.periods[f.periods.length - 1] : null;
  return (
    <footer className="flex flex-col gap-1.5 border-t border-line pt-3 text-xs leading-relaxed text-muted">
      {note && <p className="m-0">{note}</p>}
      <dl className="m-0 flex flex-col gap-y-1 sm:flex-row sm:flex-wrap sm:gap-x-5">
        <div>
          <dt className="inline text-faint">Giá: </dt>
          <dd className="m-0 inline tabular-nums">{s ? `đóng cửa phiên ${fmtDate(s.as_of)}, nghìn đồng, nến ngày đã điều chỉnh` : "—"}</dd>
        </div>
        <div>
          <dt className="inline text-faint">Báo cáo tài chính: </dt>
          <dd className="m-0 inline tabular-nums">
            {f?.available
              ? `${last ? `tới ${periodText(last.period)}, ` : ""}${demo ? "dữ liệu tổng hợp của mã mẫu" : "chuẩn hóa theo VAS (FHSC)"}${f.fetched_at ? `, cập nhật ${fmtDateTime(f.fetched_at)}` : ""}`
              : f ? "chưa có trên máy chủ" : "đang tải"}
          </dd>
        </div>
      </dl>
      <p className="m-0">Đối chiếu báo cáo gốc doanh nghiệp công bố trước khi dùng. Số liệu để tham khảo, không phải khuyến nghị mua bán.</p>
    </footer>
  );
}

const H2 = "m-0 text-xl leading-snug font-semibold tracking-tight";
const SECTION = "border-t border-line py-8 sm:py-9";
const LINK = "inline-flex h-10 max-sm:h-11 cursor-pointer items-center rounded-lg border border-line-strong px-3.5 text-sm font-medium text-fg hover:border-muted";

function SectionHead({ id, title, chart, children }: { id: string; title: string; chart?: string; children?: React.ReactNode }) {
  return (
    <>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1"><h2 id={id} className={H2}>{title}</h2>{chart && <ChartLesson chart={chart} />}</div>
      {children && <p className="mt-1 mb-0 max-w-[74ch] text-sm text-muted">{children}</p>}
    </>
  );
}

/** Câu chuyện 12 tháng: tiêu đề, giải thích, ba số đáng chú ý (server soạn); bên phải ba hình chung trục quý. */
function Story({ d, brief, onOpen }: { d: Financials; brief: FinancialBrief; onOpen: (t: OverviewTarget) => void }) {
  return (
    <section aria-labelledby="ov-pictures" className="grid gap-8 pt-2 pb-9 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-14">
      <div className="flex min-w-0 flex-col">
        <h2 id="ov-pictures" className="m-0 text-[clamp(27px,3vw,42px)] leading-[1.14] font-semibold tracking-[-0.03em] text-balance">{brief.story.title}</h2>
        {brief.story.lead && <p className="mt-4 mb-0 max-w-[52ch] text-base text-fg-2 tabular-nums">{brief.story.lead}</p>}
        <dl className="mt-6 mb-0 lg:mt-auto lg:pt-6">
          {brief.story.facts.map((f) => (
            <div key={f.key} id={f.key === "margin" ? "ov-margin" : undefined} className="grid grid-cols-[92px_minmax(0,1fr)] gap-x-4 border-t border-line py-3 tabular-nums sm:grid-cols-[104px_minmax(0,1fr)]">
              <dt className="text-xl leading-7 font-semibold whitespace-nowrap text-fg">{f.value}</dt>
              <dd className="m-0 text-sm leading-7 text-fg-2">{f.text} <span className="ml-1.5 inline-flex align-middle"><LessonChip id={f.lesson} /></span></dd>
            </div>
          ))}
        </dl>
        <div className="mt-2 flex flex-wrap items-center gap-3"><button type="button" onClick={() => onOpen("ket-qua-kinh-doanh")} className={LINK}>Xem kết quả kinh doanh</button><ChartLesson chart="ov-growth" /></div>
      </div>
      <div id="ov-growth" className="min-w-0 rounded-xl"><TrendPanels points={d.income?.series ?? []} /></div>
    </section>
  );
}

/** "Tăng từ 1,41." hoặc "Gần như giữ nguyên." so theo số đang hiện. */
function Moved({ now, before, text, down, up }: { now: number; before: number | undefined; text: string; down: string; up: string }) {
  if (before == null) return null;
  if (now === before) return <>Gần như giữ nguyên. </>;
  return <><span className={now > before ? up : down}>{now > before ? "Tăng" : "Giảm"}</span> từ {text}. </>;
}

/** ROE tách thành tích ba phần. */
function RoeSplit({ d: { title, now, year_ago: before } }: { d: NonNullable<FinancialBrief["dupont"]> }) {
  const parts = [
    { k: "Biên ròng", v: fmtWeight(now.net_margin), note: <><Moved now={now.net_margin} before={before?.net_margin} text={fmtWeight(before?.net_margin)} down="text-neg" up="text-pos" />
      {now.net_margin < 0 ? `100 đồng bán ra lỗ ${fmtDec2(-now.net_margin)} đồng.` : `100 đồng bán ra còn ${fmtDec2(now.net_margin)} đồng lãi cho cổ đông công ty mẹ.`}</> },
    { k: "Vòng quay tài sản", v: fmtDec2(now.turnover), note: <><Moved now={now.turnover} before={before?.turnover} text={fmtDec2(before?.turnover)} down="text-neg" up="text-pos" />
      1 đồng tài sản tạo {fmtDec2(now.turnover)} đồng doanh thu mỗi năm.</> },
    { k: "Đòn bẩy", v: fmtDec2(now.leverage), note: <><Moved now={now.leverage} before={before?.leverage} text={fmtDec2(before?.leverage)} down="text-fg" up="text-notice-warn" />
      1 đồng vốn chủ đang gánh {fmtDec2(now.leverage)} đồng tài sản, phần còn lại chủ yếu là nợ.</> },
  ];
  const big = "text-[34px] leading-[52px] font-semibold tracking-[-0.03em] whitespace-nowrap sm:text-[40px]";
  return (
    <section aria-labelledby="ov-efficiency" className={SECTION}>
      <SectionHead id="ov-efficiency" title={title} chart="ov-efficiency">ROE là tích của ba con số. Tách ra để thấy doanh nghiệp sinh lời nhờ bán có lãi, quay vốn nhanh hay dùng nhiều nợ.</SectionHead>
      <div className="mt-5 grid grid-cols-[24px_minmax(0,1fr)] items-start gap-x-2.5 gap-y-4 tabular-nums lg:grid-cols-[1.1fr_auto_1fr_auto_1fr_auto_1fr] lg:gap-x-6">
        <div className="max-lg:col-span-2">
          <div className={big}>{fmtWeight(now.roe)}</div>
          <h3 className="m-0 text-[15px] font-semibold">ROE 12 tháng</h3>
          {before && <p className="mt-1.5 mb-0 text-sm text-fg-2">Năm trước {fmtWeight(before.roe)}</p>}
        </div>
        {parts.map((p, i) => (
          <Fragment key={p.k}>
            <span className="text-[28px] leading-[52px] text-muted"><span aria-hidden="true">{i ? "×" : "="}</span><span className="sr-only">{i ? "nhân" : "bằng"}</span></span>
            <div>
              <div className={big}>{p.v}</div>
              <h3 className="m-0 text-[15px] font-semibold">{p.k}</h3>
              <p className="mt-1.5 mb-0 text-sm text-fg-2">{p.note}</p>
            </div>
          </Fragment>
        ))}
      </div>
    </section>
  );
}

function Days({ label, now, before }: { label: string; now: number | null; before: number | null }) {
  const diff = now != null && before != null ? now - before : null;
  return (
    <div>
      <dt className="text-[13px] text-muted">{label}</dt>
      <dd className="m-0 text-[22px] leading-8 font-semibold">{now == null ? "—" : `${fmtInt(now)} ngày`}
        {diff != null && <span className={cx("block text-[13px] leading-5 font-normal", diff > 0 ? "text-notice-warn" : diff < 0 ? "text-pos" : "text-muted")}>
          {diff === 0 ? "Bằng năm trước" : `${diff > 0 ? "Chậm" : "Nhanh"} hơn ${fmtInt(Math.abs(diff))} ngày`}</span>}
      </dd>
    </div>
  );
}

/** Lợi nhuận so với tiền thật: ba thanh chung một thang, số âm tô đỏ. */
function CashQuality({ q, label }: { q: FinancialBrief["quality"]; label: string }) {
  const bars = [{ k: "Lợi nhuận sau thuế", v: q.net_profit }, { k: "Tiền từ kinh doanh", v: q.cfo }, { k: "Còn lại sau đầu tư", v: q.after_investing }];
  const max = Math.max(1, ...bars.map((b) => Math.abs(b.v ?? 0)));
  return (
    <div>
      <SectionHead id="ov-cash" title={q.title} chart="ov-cash">12 tháng đến {label}, tỷ đồng.</SectionHead>
      <dl className="mt-4 mb-0 tabular-nums">
        {bars.map((b) => (
          <div key={b.k} className="grid grid-cols-[112px_minmax(0,1fr)_72px] items-center gap-2.5 py-1.5 text-sm sm:grid-cols-[150px_minmax(0,1fr)_92px]">
            <dt className="text-fg-2">{b.k}</dt>
            <dd aria-hidden="true" className="m-0"><span className={cx("block h-5.5 rounded-r", (b.v ?? 0) < 0 ? "bg-neg" : "bg-fin-revenue")} style={{ width: `${(Math.abs(b.v ?? 0) / max) * 100}%` }} /></dd>
            <dd className={cx("m-0 text-right font-semibold", (b.v ?? 0) < 0 && "text-neg")}>{fmtTy(b.v)}</dd>
          </div>
        ))}
      </dl>
      <dl className="mt-4 mb-0 grid grid-cols-2 gap-6 border-t border-line pt-4 tabular-nums">
        <Days label="Số ngày thu tiền" now={q.receivable_days} before={q.receivable_days_year_ago} />
        <Days label="Số ngày tồn kho" now={q.inventory_days} before={q.inventory_days_year_ago} />
      </dl>
    </div>
  );
}

const STATUS = { flag: { text: "▲ Cần đọc kỹ", cls: "text-notice-warn" }, ok: { text: "✓ Không thấy", cls: "text-muted" }, na: { text: "Chưa đủ số liệu", cls: "text-muted" } } as const;
const ORDER = { flag: 0, ok: 1, na: 2 } as const;

function Signals({ list, onOpen }: { list: FinancialSignal[]; onOpen: (t: OverviewTarget) => void }) {
  const flagged = list.filter((s) => s.status === "flag").length;
  const missing = list.filter((s) => s.status === "na").length;
  return (
    <section aria-labelledby="ov-health" className={SECTION}>
      <SectionHead id="ov-health" title={flagged ? `${flagged} trong ${list.length} dấu hiệu cần đọc kỹ` : `Không thấy dấu hiệu nào trong ${list.length} dấu hiệu cần đọc kỹ`} chart="ov-health">
        Mỗi dòng là một câu hỏi để tra thuyết minh báo cáo, không phải kết luận về doanh nghiệp.{missing > 0 && ` ${missing} dấu hiệu chưa đủ số liệu để xét.`}
      </SectionHead>
      <div className="mt-4 border-b border-line">
        {[...list].sort((a, b) => ORDER[a.status] - ORDER[b.status]).map((s) => (
          <details key={s.key} className="group border-t border-line">
            <summary className="grid cursor-pointer list-none grid-cols-[minmax(0,1fr)_16px] items-center gap-x-3 gap-y-0.5 px-1 py-3.5 text-sm hover:bg-surface focus-visible:outline-2 focus-visible:outline-pos lg:grid-cols-[124px_minmax(0,1fr)_auto_16px] lg:gap-x-4 [&::-webkit-details-marker]:hidden">
              <span className={cx("text-[13px] font-medium max-lg:col-start-1", STATUS[s.status].cls)}>{STATUS[s.status].text}</span>
              <span className="text-[15px] text-fg max-lg:col-start-1">{s.label}</span>
              <span className="flex flex-wrap gap-x-4 text-fg tabular-nums max-lg:col-start-1">
                {s.metrics.map((m) => <span key={m.label} className="whitespace-nowrap"><span className="text-xs text-muted">{m.label} </span><b className="font-semibold">{metricText(m)}</b></span>)}
              </span>
              <ChevronDown aria-hidden="true" className="size-4 text-muted transition-transform group-open:rotate-180 motion-reduce:transition-none max-lg:col-start-2 max-lg:row-span-3 max-lg:row-start-1" />
            </summary>
            <div className="flex max-w-[86ch] flex-col items-start gap-2 px-1 pb-4 text-sm text-fg-2 lg:pl-36">
              {s.meaning && <p className="m-0">{s.meaning}</p>}
              {s.check && <p className="m-0"><span className="font-semibold text-fg">Đọc thêm ở thuyết minh: </span>{s.check}</p>}
              <p className="m-0 text-[13px] text-muted">Cách tính: {s.rule}</p>
              <LessonChip id={s.lesson} />
            </div>
          </details>
        ))}
      </div>
      <button type="button" onClick={() => onOpen("suc-khoe")} className={cx(LINK, "mt-4")}>Mở Sức khỏe tài chính</button>
    </section>
  );
}

/** Định giá và giao dịch: phần không nằm trong báo cáo tài chính, có số kể cả khi mã chưa có báo cáo. */
function PriceFacts({ s }: { s: StockSummary | null }) {
  return (
    <section aria-labelledby="ov-valuation" className={SECTION}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 id="ov-valuation" className={H2}>Định giá và giao dịch</h2>
        <span className="flex gap-3"><ChartLesson chart="ov-pe" /><ChartLesson chart="ov-pb" /></span>
      </div>
      <dl className="mt-4 mb-0 grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
        <Metric id="ov-pe" label="P/E" help="Giá chia EPS 4 quý gần nhất: trả bao nhiêu đồng cho 1 đồng lợi nhuận một năm. EPS âm hoặc chưa có số thì không tính. Xem bài 5.3 khóa Phân tích cơ bản."
          sub={s?.eps_period ? `EPS đến ${s.eps_period}` : undefined}>
          {fmtDec2(s?.pe)}
        </Metric>
        <Metric id="ov-pb" label="P/B" help="Giá chia giá trị sổ sách mỗi cổ phiếu (vốn chủ của cổ đông công ty mẹ ở kỳ báo cáo gần nhất chia cổ phiếu lưu hành). Vốn chủ âm hoặc chưa có báo cáo thì không tính. Xem bài 5.2 khóa Phân tích cơ bản."
          sub={s?.book_value_per_share == null ? undefined : `Sổ sách ${fmtMoney(s.book_value_per_share)}`}>
          {fmtDec2(s?.pb)}
        </Metric>
        <Metric label="KLTB 20 phiên" help="Khối lượng khớp trung bình 20 phiên gần nhất (cổ phiếu): càng lớn thì càng dễ mua bán mà ít làm xê dịch giá.">
          {fmtVolume(s?.avg_vol_20d)}
        </Metric>
        <Metric label="Biên độ phiên (ATR)" help="Dao động trung bình một phiên trong 14 phiên (ATR), theo % giá và theo giá (nghìn đồng)."
          sub={s?.atr == null ? undefined : `±${fmtPrice(s.atr)} / phiên`}>
          {s?.atr_pct == null ? "—" : fmtWeight(s.atr_pct)}
        </Metric>
        <Metric label="Hiệu suất 1T / 3T" wrap help="Thay đổi giá đóng cửa so với 21 phiên (khoảng 1 tháng) và 63 phiên (khoảng 3 tháng) trước.">
          <span className="whitespace-nowrap"><span className="text-xs font-normal text-muted">1T </span><span className={tone(s?.perf_1m)}>{fmtPct2(s?.perf_1m)}</span></span>
          <span className="whitespace-nowrap"><span className="text-xs font-normal text-muted">3T </span><span className={tone(s?.perf_3m)}>{fmtPct2(s?.perf_3m)}</span></span>
        </Metric>
        <Metric label="Room ngoại còn lại" help="Số cổ phiếu nước ngoài còn được mua thêm, so với cổ phiếu lưu hành, theo ảnh chụp Bước giá phiên gần nhất. Chỉ có với mã đang theo dõi Bước giá."
          sub={s?.foreign_room == null ? undefined : `${fmtCompactShares(s.foreign_room)} cp`}>
          {s?.foreign_room_pct == null ? "—" : fmtWeight(s.foreign_room_pct)}
        </Metric>
      </dl>
    </section>
  );
}

/** Chưa có câu chuyện để kể: lỗi tải, mã chưa có báo cáo hoặc mẫu riêng. Giữ id `ov-pictures` cho link từ bài học. */
function NoReport({ symbol, title, text, alert = false }: { symbol: string; title: string; text: string; alert?: boolean }) {
  return (
    <section aria-labelledby="ov-pictures" role={alert ? "alert" : undefined} className="flex flex-col items-start gap-3 pt-3 pb-8">
      <h2 id="ov-pictures" className="m-0 text-[clamp(24px,2.6vw,34px)] leading-tight font-semibold tracking-[-0.025em] text-balance">{title}</h2>
      <p className="m-0 max-w-[62ch] text-base text-fg-2">{text}</p>
      <div className="flex flex-wrap gap-2">
        {alert && <button type="button" onClick={() => window.location.reload()} className={LINK}>Thử lại</button>}
        {symbol !== DEMO_SYMBOL && <Link href={fundamentalHref(DEMO_SYMBOL)} className={LINK}>Xem dữ liệu mẫu mã {DEMO_SYMBOL}</Link>}
      </div>
    </section>
  );
}

function StoryGhost() {
  return (
    <div aria-hidden="true">
      <div className="grid gap-8 pt-2 pb-9 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-14">
        <div className="flex flex-col gap-4"><Skeleton className="h-36 w-full" /><Skeleton className="h-16 w-4/5" /><Skeleton className="mt-auto h-40 w-full" /></div>
        <Skeleton className="h-[588px] rounded-xl lg:h-[464px]" />
      </div>
      <div className={SECTION}><Skeleton className="h-52 w-full" /></div>
    </div>
  );
}

export function FundamentalOverview({ symbol, summary: s, financials: d, error, implied, onOpen }: {
  symbol: string;
  /** Số liệu mã (`useSummary` ở FundamentalView, dùng chung với StockHeader) */
  summary: StockSummary | null;
  /** Lỗi tải báo cáo tài chính: phần câu chuyện báo lỗi, các khối khác vẫn hiện */
  error: string | null;
  /** Báo cáo theo quý; null khi đang tải */
  financials: Financials | null;
  implied: ReturnType<typeof useImpliedGrowth>;
  onOpen: (t: OverviewTarget) => void;
}) {
  const stale = s != null && s.symbol !== symbol;
  const loading = d == null && !error;
  const brief = d?.brief ?? null;
  return (
    <div aria-busy={loading || s == null} className={cx("flex flex-col transition-opacity duration-150", stale && "opacity-60")}>
      {error ? <NoReport symbol={symbol} alert title="Không tải được báo cáo tài chính" text={error} />
        : loading ? <StoryGhost />
          : d?.available && !d.supported ? (
            <NoReport symbol={symbol} title={`${symbol} lập báo cáo theo mẫu riêng`} text="Ngân hàng, công ty chứng khoán và bảo hiểm có mẫu báo cáo khác, trang này chưa dựng hình. Bạn vẫn xem được định giá và giao dịch bên dưới." />
          ) : !brief || !d ? (
            <NoReport symbol={symbol} title={`Chưa có báo cáo tài chính của ${symbol}`} text="Số liệu cập nhật định kỳ sau mùa báo cáo. Bạn vẫn xem được định giá và giao dịch bên dưới." />
          ) : (
            <>
              <Story d={d} brief={brief} onOpen={onOpen} />
              {brief.dupont ? <RoeSplit d={brief.dupont} /> : (
                <section aria-labelledby="ov-efficiency" className={SECTION}><SectionHead id="ov-efficiency" title="Chưa tách được ROE" chart="ov-efficiency">Thiếu số vốn chủ, tổng tài sản hoặc chưa đủ 4 quý.</SectionHead></section>
              )}
              <section className={cx(SECTION, "grid gap-10 lg:grid-cols-2 lg:gap-14")}>
                <CashQuality q={brief.quality} label={brief.label} />
                <ImpliedTeaser state={implied} onOpen={() => onOpen("dinh-gia-nguoc")} />
              </section>
              {d.signals && <Signals list={d.signals} onOpen={onOpen} />}
            </>
          )}
      <PriceFacts s={s} />
      <DataSources symbol={symbol} summary={s} financials={d}
        note={<>&quot;12 tháng&quot; là tổng 4 quý gần nhất, so với 4 quý liền trước đó.</>} />
    </div>
  );
}
