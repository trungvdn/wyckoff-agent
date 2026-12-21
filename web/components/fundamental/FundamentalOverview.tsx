"use client";

// Tab Tổng quan của trang Phân tích cơ bản (docs/financials.md#tab-tổng-quan): đầu trang (tên, sàn, ngành, giá đóng cửa),
// Bức tranh nhanh (bốn thẻ bấm được mở tab chi tiết, mỗi thẻ một đường sparkline 8 kỳ), Định giá và Giao dịch.
// Số do `/api/stocks/{mã}/summary` và khối `overview` của `/api/stocks/{mã}/financials` tính; giao diện chỉ định dạng,
// phép chia trong Sparkline là tỷ lệ để vẽ.
import { AlertTriangle, ChevronRight } from "lucide-react";
import { useEffect, useState } from "react";
import { Metric } from "@/components/paper/PaperInfo";
import { Card, CardHeader, Eyebrow, cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { WatchToggle } from "@/components/watchlist/WatchButton";
import { getStockSummary } from "@/lib/api";
import {
  fmtCompactShares, fmtCompactVnd, fmtDate, fmtDateTime, fmtDec2, fmtMoney, fmtPct, fmtPct2, fmtPrice, fmtRate, fmtSignedDec2, fmtTimes,
  fmtTy, fmtVolume, fmtWeight,
} from "@/lib/format";
import type { FinancialOverview, Financials, StockSummary } from "@/lib/types";
import { ChartLesson } from "./LessonDrawer";

export type OverviewTarget = "ket-qua-kinh-doanh" | "can-doi-ke-toan" | "luu-chuyen-tien-te" | "suc-khoe";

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

/** Chip trạng thái dữ liệu nhỏ (chấm màu + chữ), cùng kiểu chip "Tổng hợp · ngày" của thanh mã trang Phương pháp Wyckoff. */
function DataChip({ dot, children, title }: { dot: string; children: React.ReactNode; title?: string }) {
  return (
    <span title={title} className="inline-flex h-5 max-w-full items-center gap-1.5 rounded-full border border-line-strong px-2 text-[11px] font-medium whitespace-nowrap text-fg-2 tabular-nums">
      <span aria-hidden="true" className={cx("size-1.5 flex-none rounded-full", dot)} />
      <span className="truncate">{children}</span>
    </span>
  );
}

/** Thanh mã gọn của trang Phân tích cơ bản, cùng kiểu thanh mã trang Phương pháp Wyckoff (StockOverview): Theo dõi, mã,
 *  sàn, tên, ngành; giá, biến động và hai chip thời điểm (giá đóng cửa phiên nào, báo cáo tài chính tới kỳ nào); bốn chỉ
 *  số định giá; bên phải chuyển mục con Cơ bản / Wyckoff, ô mã và nút Mua, Bán (chỉ admin bật DNSE). */
export function StockHeader({ symbol, summary: s, error, report, aside }: {
  symbol: string; summary: StockSummary | null; error: string | null;
  /** Kỳ báo cáo tài chính gần nhất (nhãn "Q3/2026"), null khi chưa có hoặc đang tải */
  report: string | null;
  /** Ô mã, chuyển mục con, Mua / Bán: dựng ở FundamentalView để header không phụ thuộc layout */
  aside: React.ReactNode;
}) {
  const stale = s != null && s.symbol !== symbol;
  const flat = s?.change == null || s.change === 0;
  const metrics = [
    { k: "Vốn hóa", v: fmtCompactVnd(s?.market_cap, true) },
    { k: "P/E", v: fmtDec2(s?.pe) },
    { k: "P/B", v: fmtDec2(s?.pb) },
    { k: "EPS 12T", v: s?.eps_ttm == null ? "—" : fmtMoney(s.eps_ttm) },
  ];
  const chips = s && (
    <>
      <DataChip dot="bg-ref" title="Giá đóng cửa phiên gần nhất, nghìn đồng, đã điều chỉnh">Giá <span className="max-[399px]:hidden">đóng cửa </span>{fmtDate(s.as_of)}</DataChip>
      {report && <DataChip dot="bg-fin-revenue" title="Kỳ báo cáo tài chính gần nhất đã có số">BCTC {report}</DataChip>}
    </>
  );
  return (
    <section aria-labelledby="fa-symbol" className="rounded-[10px] border border-line bg-surface">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5 px-3 py-2.5 min-[1360px]:flex-nowrap min-[1360px]:gap-x-5 min-[1360px]:py-2">
        {/* Trái: Theo dõi, mã, giá và thời điểm dữ liệu */}
        <div className={cx("order-1 flex min-w-0 grow basis-full items-center gap-2.5 transition-opacity duration-150 sm:basis-auto min-[1360px]:order-none min-[1360px]:grow-0 min-[1360px]:gap-4", stale && "opacity-60")}>
          <WatchToggle symbol={symbol} compact className="-ml-1 size-10 min-[1360px]:size-8" />
          <div className="flex min-w-0 flex-1 flex-col min-[1360px]:flex-none">
            <div className="flex min-w-0 items-center gap-1.5">
              <h1 id="fa-symbol" className="m-0 truncate font-mono text-lg leading-6 font-bold tracking-tight text-fg">{symbol}</h1>
              {s?.exchange && (
                <span className="h-4 flex-none rounded border border-line-strong px-1 font-mono text-[9px] leading-[14px] font-medium text-fg-2">{s.exchange}</span>
              )}
            </div>
            <span title={[s?.name, s?.industry].filter(Boolean).join(" · ") || undefined}
              className="block h-4 max-w-full truncate text-[11px] leading-4 text-muted sm:max-w-[14rem]">
              {s ? (s.name ?? s.industry ?? "") : ""}
            </span>
          </div>
          {error ? (
            <p role="alert" className="m-0 ml-auto text-xs text-neg min-[1360px]:ml-0">Không tải được giá: {error}</p>
          ) : s == null ? (
            <span aria-hidden="true" className="ml-auto flex flex-col items-end gap-1 min-[1360px]:ml-0 min-[1360px]:items-start">
              <Skeleton className="h-6 w-28" /><Skeleton className="h-4 w-36" />
            </span>
          ) : (
            <div role="group" aria-label={`Giá ${symbol}`} className="ml-auto flex flex-none flex-col items-end gap-1 min-[1360px]:ml-0 min-[1360px]:items-start">
              <span className="flex flex-col items-end font-mono tabular-nums min-[400px]:flex-row min-[400px]:flex-wrap min-[400px]:items-baseline min-[400px]:justify-end min-[400px]:gap-x-2">
                <span className={cx("text-xl leading-6 font-semibold min-[400px]:text-[22px]", flat ? "text-ref" : tone(s.change))}>{fmtPrice(s.price)}</span>
                <span className={cx("text-[13px] font-medium whitespace-nowrap", tone(s.change))}>
                  {fmtSignedDec2(s.change)} ({fmtPct2(s.change_pct)})
                </span>
              </span>
              <span className="hidden flex-wrap gap-1.5 min-[1360px]:flex">{chips}</span>
            </div>
          )}
        </div>
        {/* Màn hẹp: hai chip thời điểm xuống hàng riêng để không đè lên tên công ty; dưới 400px chip giá rút còn "Giá dd/mm/yyyy"
            (title giữ nghĩa đủ) để hai chip nằm một dòng */}
        {s != null && !error && <div className="order-3 flex basis-full flex-wrap gap-1.5 max-[399px]:flex-nowrap min-[1360px]:hidden">{chips}</div>}
        {/* Giữa: chỉ số định giá, nhãn nhỏ trên số lớn, vạch dọc ngăn */}
        <dl aria-label="Định giá" className="order-4 m-0 grid basis-full grid-cols-2 gap-y-2 border-t border-line pt-2.5 min-[400px]:grid-cols-4 min-[400px]:gap-y-0 min-[1360px]:order-none min-[1360px]:flex-1 min-[1360px]:basis-auto min-[1360px]:border-t-0 min-[1360px]:border-l min-[1360px]:pt-0 min-[1360px]:pl-1">
          {/* Dưới 400px xếp 2 x 2 để Vốn hóa, EPS không bị cắt; vạch dọc ngăn đặt theo vị trí từng ô (không dùng divide-x vì lưới đổi số cột) */}
          {metrics.map((m, i) => (
            <div key={m.k} className={cx("flex min-w-0 flex-col border-line pr-2 sm:pr-4",
              i % 2 === 1 ? "border-l pl-3 sm:pl-4" : i === 2 ? "pl-0 min-[400px]:border-l min-[400px]:pl-3 sm:pl-4" : "pl-0",
              "min-[1360px]:pl-4")}>
              <dt className="text-[11px] whitespace-nowrap text-muted">{m.k}</dt>
              <dd className="m-0 truncate font-mono text-sm leading-5 font-semibold text-fg tabular-nums sm:text-base">
                {s == null ? <Skeleton className="mt-0.5 h-4 w-14" /> : m.v}
              </dd>
            </div>
          ))}
        </dl>
        {/* Phải: chuyển mục con, ô mã, Mua / Bán */}
        <div className="order-5 flex min-w-0 basis-full flex-wrap items-center gap-2 min-[400px]:flex-nowrap sm:order-2 sm:basis-auto sm:flex-none min-[1360px]:order-none">{aside}</div>
      </div>
    </section>
  );
}

/** Sparkline có tương tác: rê chuột, chạm hoặc phím mũi tên chọn một kỳ, hiện chấm và tooltip "kỳ · số". Không chọn thì
 *  đánh dấu kỳ cuối. Thiếu số thì đứt đoạn. Phép chia ở đây chỉ để đổi số sang tọa độ vẽ. */
function Sparkline({ values, periods, fmt, label, color }: {
  values: (number | null)[]; periods: string[]; fmt: (v: number) => string; label: string;
  /** Màu từ token, cùng màu đường của biểu đồ chi tiết ở tab tương ứng */
  color: string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const nums = values.filter((v): v is number => v != null);
  if (nums.length < 2) return <div aria-hidden="true" className="h-14" />;
  const lo = Math.min(...nums);
  const span = Math.max(...nums) - lo || 1;
  const n = values.length;
  const x = (i: number) => (n <= 1 ? 50 : (i / (n - 1)) * 100);
  const y = (v: number) => 34 - ((v - lo) / span) * 28;   // khung 0..40, chừa 6 trên, 6 dưới cho chấm
  const segs: number[][] = [[]];
  values.forEach((v, i) => {
    if (v == null) { if (segs[segs.length - 1].length) segs.push([]); return; }
    segs[segs.length - 1].push(i);
  });
  const lastIdx = values.reduce<number>((acc, v, i) => (v != null ? i : acc), -1);
  const at = hover ?? lastIdx;
  const v = values[at];
  const pick = (clientX: number, el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    const i = Math.round(((clientX - r.left) / Math.max(1, r.width)) * (n - 1));
    setHover(Math.min(n - 1, Math.max(0, i)));
  };
  const summary = `${label}: ${values.map((x, i) => `${periodText(periods[i] ?? "")} ${x == null ? "chưa có số" : fmt(x)}`).join(", ")}`;
  return (
    <div className="flex flex-col gap-1">
      <div
        tabIndex={0}
        role="img"
        aria-label={summary}
        onPointerMove={(e) => pick(e.clientX, e.currentTarget)}
        onPointerDown={(e) => pick(e.clientX, e.currentTarget)}
        onPointerLeave={() => setHover(null)}
        onBlur={() => setHover(null)}
        onKeyDown={(e) => {
          if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
          e.preventDefault();
          setHover((h) => Math.min(n - 1, Math.max(0, (h ?? lastIdx) + (e.key === "ArrowRight" ? 1 : -1))));
        }}
        className="relative h-14 cursor-crosshair touch-pan-y rounded-md outline-none focus-visible:ring-2 focus-visible:ring-line-strong"
        style={{ color }}
      >
        <svg aria-hidden="true" viewBox="0 0 100 40" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
          {segs.filter((sg) => sg.length > 1).map((sg) => {
            const pts = sg.map((i) => `${x(i).toFixed(2)},${y(values[i] as number).toFixed(2)}`);
            return (
              <g key={sg[0]}>
                <polygon points={`${x(sg[0]).toFixed(2)},40 ${pts.join(" ")} ${x(sg[sg.length - 1]).toFixed(2)},40`} fill="currentColor" opacity="0.1" />
                <polyline points={pts.join(" ")} fill="none" stroke="currentColor" strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
              </g>
            );
          })}
          {hover != null && <line x1={x(hover)} x2={x(hover)} y1="0" y2="40" stroke="var(--color-line-strong)" strokeWidth="1" vectorEffect="non-scaling-stroke" strokeDasharray="2 2" />}
        </svg>
        {v != null && (
          <span aria-hidden="true" className="pointer-events-none absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-current ring-2 ring-sunken"
            style={{ left: `${x(at)}%`, top: `${(y(v) / 40) * 100}%` }} />
        )}
        {hover != null && (
          <span aria-hidden="true" className={cx(
            "pointer-events-none absolute -top-8 z-10 rounded-md border border-line-strong bg-raised px-2 py-1 font-mono text-[11px] whitespace-nowrap text-fg shadow-lg tabular-nums",
            x(hover) < 25 ? "translate-x-0" : x(hover) > 75 ? "-translate-x-full" : "-translate-x-1/2")}
            style={{ left: `${x(hover)}%` }}>
            <span className="font-sans text-muted">{periodText(periods[hover] ?? "")} · </span>{v == null ? "chưa có số" : fmt(v)}
          </span>
        )}
      </div>
      <span aria-hidden="true" className="flex justify-between font-mono text-[10px] text-faint tabular-nums">
        <span>{periodText(periods[0] ?? "")}</span><span>{periodText(periods[n - 1] ?? "")}</span>
      </span>
    </div>
  );
}

/** Thẻ Bức tranh nhanh: phần trên (tiêu đề, số chính, so sánh) bấm mở tab chi tiết; sparkline tương tác riêng (không nằm
 *  trong nút để chạm xem số không chuyển tab); dưới là dòng so sánh và nhãn bài học. */
function PictureCard({ id, title, target, onOpen, spark, headline, delta, caption, warn = false, children }: {
  /** id thẻ, khớp bảng hình -> bài `FUNDAMENTAL_CHARTS` của server */
  id: string;
  title: string; target: OverviewTarget; onOpen: (t: OverviewTarget) => void;
  spark: React.ReactNode;
  /** số lớn nhất của thẻ, và dòng chú thích ngay dưới */
  headline: React.ReactNode; caption: string;
  /** Huy hiệu so sánh cạnh số chính (so cùng kỳ) */
  delta?: React.ReactNode;
  /** Thẻ có dấu hiệu cần chú ý: viền, chấm tiêu đề màu cảnh báo */
  warn?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div id={id} className={cx("flex min-w-0 flex-col gap-3 rounded-xl border bg-sunken p-4 transition-colors",
      warn ? "border-notice-warn/40 hover:border-notice-warn/70" : "border-line hover:border-line-strong")}>
      <button type="button" onClick={() => onOpen(target)} aria-label={`${title}: mở chi tiết`}
        className="group -m-1 flex min-w-0 cursor-pointer flex-col gap-2 rounded-lg p-1 text-left outline-none focus-visible:ring-2 focus-visible:ring-pos">
        <span className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold tracking-wide text-fg-2 uppercase">{title}</span>
          <span className="inline-flex items-center gap-0.5 text-[11px] text-muted transition-colors group-hover:text-fg">
            Chi tiết<ChevronRight aria-hidden="true" className="size-3.5 transition-transform group-hover:translate-x-0.5" />
          </span>
        </span>
        <span className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
          <span className="font-mono text-[26px] leading-8 font-semibold tracking-tight tabular-nums">{headline}</span>
          {delta}
        </span>
        <span className="-mt-1 text-xs text-muted">{caption}</span>
      </button>
      {spark}
      <div className="flex flex-col gap-1.5 border-t border-line pt-2.5 text-sm">{children}</div>
      <div className="mt-auto flex min-h-7 items-center"><ChartLesson chart={id} /></div>
    </div>
  );
}

/** Huy hiệu % so sánh: nền nhạt theo chiều tăng giảm. */
function Delta({ x, label }: { x: number | null | undefined; label: string }) {
  if (x == null) return null;
  const cls = x === 0 ? "bg-ref/10 text-ref" : x > 0 ? "bg-pos-soft text-pos" : "bg-neg-soft text-neg";
  return (
    <span title={label} className={cx("inline-flex h-5 items-center rounded px-1.5 font-mono text-xs font-semibold tabular-nums", cls)}>
      {fmtPct(x)}<span className="ml-1 font-sans font-normal opacity-80">YoY</span>
    </span>
  );
}

function Line({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <span className="flex items-baseline justify-between gap-2">
      <span title={label} className="truncate text-xs text-muted">{label}</span>
      <span className="font-mono font-semibold whitespace-nowrap text-fg tabular-nums">{children}</span>
    </span>
  );
}

const PICTURE_TITLES = ["Tăng trưởng", "Biên lợi nhuận", "Hiệu quả vốn", "Sức khỏe"];
const PICTURE_GRID = "grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4";

function Pictures({ o, onOpen }: { o: FinancialOverview | null; onOpen: (t: OverviewTarget) => void }) {
  if (o == null) {
    return (
      <div className={PICTURE_GRID}>
        {PICTURE_TITLES.map((t) => (
          <div key={t} className="flex min-h-32 flex-col gap-2 rounded-xl border border-dashed border-line bg-sunken px-4 py-4">
            <span className="text-xs font-semibold tracking-wide text-fg-2 uppercase">{t}</span>
            <span className="text-sm text-muted">Chưa có số liệu</span>
          </div>
        ))}
      </div>
    );
  }
  const sp = o.spark;
  const periods = sp.map((x) => x.period);
  const warn = o.flagged.length > 0;
  // ROE cùng kỳ năm trước: tra đúng kỳ đó trong chuỗi `spark` do API trả (không tính lại)
  const yearAgo = `${Number(o.period.slice(0, 4)) - 1}${o.period.slice(4)}`;
  const roeYearAgo = sp.find((x) => x.period === yearAgo)?.roe ?? null;
  return (
    <div className={PICTURE_GRID}>
      <PictureCard id="ov-growth" title="Tăng trưởng" target="ket-qua-kinh-doanh" onOpen={onOpen}
        spark={<Sparkline values={sp.map((x) => x.revenue)} periods={periods} label="Doanh thu từng kỳ" color="var(--color-fin-revenue)"
          fmt={(v) => `${fmtTy(v)} tỷ`} />}
        headline={<span className="text-fg">{fmtTy(o.revenue_ttm)}<span className="ml-1 text-sm font-medium text-muted">tỷ</span></span>}
        delta={<Delta x={o.revenue_ttm_yoy} label="Doanh thu 12 tháng so với 12 tháng liền trước" />}
        caption="Doanh thu 12 tháng">
        <Line label="Lợi nhuận sau thuế 12 tháng">{fmtTy(o.profit_ttm)} tỷ</Line>
        <Line label="Lợi nhuận so với cùng kỳ"><span className={tone(o.profit_ttm_yoy)}>{fmtPct(o.profit_ttm_yoy)}</span></Line>
      </PictureCard>
      <PictureCard id="ov-margin" title="Biên lợi nhuận" target="ket-qua-kinh-doanh" onOpen={onOpen}
        spark={<Sparkline values={sp.map((x) => x.gross_margin)} periods={periods} label="Biên lợi nhuận gộp từng kỳ" color="var(--color-fin-profit)" fmt={fmtRate} />}
        headline={<span className="text-fg">{fmtRate(o.gross_margin_ttm)}</span>} caption="Biên lợi nhuận gộp 12 tháng">
        <Line label="Biên gộp cùng kỳ năm trước">{fmtRate(o.gross_margin_ttm_year_ago)}</Line>
        <Line label="Biên ròng 12 tháng">{fmtRate(o.net_margin_ttm)}</Line>
      </PictureCard>
      <PictureCard id="ov-efficiency" title="Hiệu quả vốn" target="suc-khoe" onOpen={onOpen}
        spark={<Sparkline values={sp.map((x) => x.roe)} periods={periods} label="ROE từng kỳ" color="var(--color-fin-equity)" fmt={fmtRate} />}
        headline={<span className="text-fg">{fmtRate(o.roe)}</span>} caption="ROE (lợi nhuận / vốn chủ)">
        <Line label="ROE cùng kỳ năm trước">{fmtRate(roeYearAgo)}</Line>
        <Line label="ROA (lợi nhuận / tài sản)">{fmtRate(o.roa)}</Line>
      </PictureCard>
      <PictureCard id="ov-health" title="Sức khỏe" target="suc-khoe" onOpen={onOpen} warn={warn}
        spark={<Sparkline values={sp.map((x) => x.liabilities_to_equity)} periods={periods} label="Nợ phải trả trên vốn chủ từng kỳ" color="var(--color-fin-liab-short)" fmt={fmtTimes} />}
        headline={(
          <span className={cx("inline-flex items-center gap-2", warn ? "text-notice-warn" : "text-fg")}>
            {warn && <AlertTriangle aria-hidden="true" className="size-5" strokeWidth={2.25} />}{o.flagged.length}
          </span>
        )}
        caption={warn ? "Dấu hiệu cần đọc kỹ" : "Không có dấu hiệu cần đọc kỹ"}>
        {warn && (
          <p title={o.flagged.join(" · ")} className="m-0 flex min-w-0 items-center gap-1.5 text-xs text-fg-2">
            <span aria-hidden="true" className="size-1.5 flex-none rounded-full bg-notice-warn" />
            <span className="truncate">{o.flagged.join(" · ")}</span>
          </p>
        )}
        <Line label="Nợ / vốn chủ">{fmtTimes(o.liabilities_to_equity)}</Line>
        <Line label="Thanh toán hiện hành">{fmtTimes(o.current_ratio)}</Line>
      </PictureCard>
    </div>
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

export function FundamentalOverview({ symbol, summary: s, financials, error: finError, onOpen }: {
  symbol: string;
  /** Số liệu mã (`useSummary` ở FundamentalView, dùng chung với StockHeader) */
  summary: StockSummary | null;
  /** Lỗi tải báo cáo tài chính: bốn thẻ báo lỗi, các khối khác vẫn hiện */
  error: string | null;
  /** null khi đang tải báo cáo tài chính */
  financials: Financials | null;
  onOpen: (t: OverviewTarget) => void;
}) {
  const stale = s != null && s.symbol !== symbol;
  const o = financials?.available && financials.supported && financials.overview
    ? financials.overview : null;
  const loadingFin = financials == null && !finError;

  return (
    <div aria-busy={s == null || stale || loadingFin} className={cx("flex flex-col gap-4 transition-opacity duration-150", stale && "opacity-60")}>
      <Card labelledBy="ov-pictures">
        <Eyebrow id="ov-pictures">Bức tranh nhanh · 12 tháng{o ? ` đến ${o.label}` : " gần nhất"}</Eyebrow>
        {finError && (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-neg/40 bg-neg/10 px-3 py-2 text-sm">
            <span className="text-neg">Không tải được báo cáo tài chính: {finError}</span>
            <button type="button" onClick={() => window.location.reload()}
              className="h-8 cursor-pointer rounded-md border border-line-strong px-3 text-xs font-medium text-fg hover:border-muted">Thử lại</button>
          </div>
        )}
        {finError ? null : loadingFin ? (
          <div aria-hidden="true" className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[300px] rounded-xl" />)}
          </div>
        ) : <Pictures o={o} onOpen={onOpen} />}
        {!loadingFin && financials && !financials.available && (
          <p className="m-0 text-xs text-muted">Chưa có báo cáo tài chính của {symbol} trên máy chủ.</p>
        )}
        {!loadingFin && financials?.available && !financials.supported && (
          <p className="m-0 text-xs text-muted">{symbol} lập báo cáo theo mẫu riêng (ngân hàng, chứng khoán hoặc bảo hiểm), chưa dựng hình.</p>
        )}
      </Card>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card labelledBy="ov-valuation">
          <CardHeader>
            <Eyebrow id="ov-valuation">Định giá</Eyebrow>
            <div className="flex min-w-0 flex-wrap items-center gap-2"><ChartLesson chart="ov-pe" /><ChartLesson chart="ov-pb" /></div>
          </CardHeader>
          <dl className="m-0 grid grid-cols-2 gap-2">
            <Metric id="ov-pe" label="P/E" help="Giá chia EPS 4 quý gần nhất: trả bao nhiêu đồng cho 1 đồng lợi nhuận một năm. EPS âm hoặc chưa có số thì không tính. Xem bài 5.3 khóa Phân tích cơ bản.">
              {fmtDec2(s?.pe)}
            </Metric>
            <Metric id="ov-pb" label="P/B" help="Giá chia giá trị sổ sách mỗi cổ phiếu (vốn chủ của cổ đông công ty mẹ ở kỳ báo cáo gần nhất chia cổ phiếu lưu hành). Vốn chủ âm hoặc chưa có báo cáo thì không tính. Xem bài 5.2 khóa Phân tích cơ bản."
              sub={s?.book_value_per_share == null ? undefined : `Sổ sách ${fmtMoney(s.book_value_per_share)} / cp`}>
              {fmtDec2(s?.pb)}
            </Metric>
            <Metric label="EPS 12 tháng" help={`Lợi nhuận sau thuế 4 quý gần nhất chia số cổ phiếu lưu hành, đồng mỗi cổ phiếu${s?.eps_period ? ` (đến ${s.eps_period})` : ""}.`}>
              {fmtMoney(s?.eps_ttm)}
            </Metric>
            <Metric label="Vốn hóa" help="Số cổ phiếu lưu hành nhân giá đóng cửa gần nhất: quy mô công ty trên thị trường.">
              {fmtCompactVnd(s?.market_cap, true)}
            </Metric>
          </dl>
        </Card>
        <Card labelledBy="ov-trading">
          <Eyebrow id="ov-trading">Giao dịch</Eyebrow>
          <dl className="m-0 grid grid-cols-2 gap-2">
            <Metric label="KLTB 20 phiên" help="Khối lượng khớp trung bình 20 phiên gần nhất (cổ phiếu): càng lớn thì càng dễ mua bán mà ít làm xê dịch giá.">
              {fmtVolume(s?.avg_vol_20d)}
            </Metric>
            <Metric label="Biên độ phiên (ATR)" help="Dao động trung bình một phiên trong 14 phiên (ATR), theo % giá và theo giá (nghìn đồng)."
              sub={s?.atr == null ? undefined : `±${fmtPrice(s.atr)} / phiên`}>
              {s?.atr_pct == null ? "—" : fmtWeight(s.atr_pct)}
            </Metric>
            <Metric label="Hiệu suất 1T / 3T" wrap help="Thay đổi giá đóng cửa so với 21 phiên (khoảng 1 tháng) và 63 phiên (khoảng 3 tháng) trước.">
              <span className="whitespace-nowrap"><span className="text-xs font-normal text-faint">1T </span><span className={tone(s?.perf_1m)}>{fmtPct2(s?.perf_1m)}</span></span>
              <span className="whitespace-nowrap"><span className="text-xs font-normal text-faint">3T </span><span className={tone(s?.perf_3m)}>{fmtPct2(s?.perf_3m)}</span></span>
            </Metric>
            <Metric label="Room ngoại còn lại" help="Số cổ phiếu nước ngoài còn được mua thêm, so với cổ phiếu lưu hành, theo ảnh chụp Bước giá phiên gần nhất. Chỉ có với mã đang theo dõi Bước giá."
              sub={s?.foreign_room == null ? undefined : `${fmtCompactShares(s.foreign_room)} cp`}>
              {s?.foreign_room_pct == null ? "—" : fmtWeight(s.foreign_room_pct)}
            </Metric>
          </dl>
        </Card>
      </div>
      <DataSources symbol={symbol} summary={s} financials={financials}
        note={<>Bấm phần trên một thẻ Bức tranh nhanh để mở tab chi tiết; rê chuột hoặc chạm vào đường nhỏ để xem số từng kỳ. &quot;12 tháng&quot; là tổng 4 quý gần nhất, so với 4 quý liền trước đó.</>} />
    </div>
  );
}
