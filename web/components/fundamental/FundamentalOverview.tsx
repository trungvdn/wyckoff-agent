"use client";

// Tab Tổng quan của trang Phân tích cơ bản (docs/financials.md#tab-tổng-quan): đầu trang (tên, sàn, ngành, giá đóng cửa),
// Bức tranh nhanh (bốn thẻ bấm được mở tab chi tiết, mỗi thẻ một đường sparkline 8 kỳ), Định giá và Giao dịch.
// Số do `/api/stocks/{mã}/summary` và khối `overview` của `/api/stocks/{mã}/financials` tính; giao diện chỉ định dạng,
// phép chia trong Sparkline là tỷ lệ để vẽ.
import { useEffect, useState } from "react";
import { Metric } from "@/components/paper/PaperInfo";
import { Card, CardHeader, Eyebrow, cx } from "@/components/ui/Card";
import { getStockSummary } from "@/lib/api";
import {
  fmtCompactShares, fmtCompactVnd, fmtDate, fmtDec2, fmtMoney, fmtPct, fmtPct2, fmtPrice, fmtRate, fmtSignedDec2, fmtTimes,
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
const toneBg = (x: number | null | undefined) => (x == null || x === 0 ? "bg-ref/10 text-ref" : x > 0 ? "bg-pos-soft text-pos" : "bg-neg-soft text-neg");

/** Thẻ danh tính mã, hiện ở đầu mọi tab của trang Phân tích cơ bản: tên, sàn, ngành, vốn hóa, P/E, P/B và giá đóng cửa. */
export function StockHeader({ symbol, summary: s, error }: { symbol: string; summary: StockSummary | null; error: string | null }) {
  const stale = s != null && s.symbol !== symbol;
  if (error) return <p role="alert" className="m-0 rounded-lg border border-neg/40 bg-neg/10 px-3 py-2 text-sm text-neg">{error}</p>;
  if (s == null) return <div aria-hidden="true" className="h-[92px] animate-pulse rounded-xl bg-surface" />;
  return (
    <header aria-label={`Thông tin ${s.symbol}`} className={cx(
      "flex flex-col gap-4 rounded-xl border border-line bg-surface px-4 py-4 transition-opacity duration-150 sm:px-5 xl:flex-row xl:items-center xl:justify-between xl:gap-8",
      stale && "opacity-60")}>
      <div className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-center sm:gap-6">
        <div className="flex min-w-0 items-center gap-3.5">
          <span aria-hidden="true" className="grid size-12 flex-none place-items-center rounded-xl bg-pos-soft font-mono text-sm font-bold text-pos">
            {s.symbol.slice(0, 3)}
          </span>
          <div className="flex min-w-0 flex-col gap-1">
            <h2 id="ov-name" className="m-0 flex min-w-0 items-baseline gap-2 text-lg font-semibold text-fg">
              <span className="font-mono">{s.symbol}</span>
              <span className="truncate text-sm font-normal text-fg-2">{s.name ?? ""}</span>
            </h2>
            <div className="flex flex-wrap gap-1.5 text-xs">
              {s.exchange && <span className="rounded-md bg-raised px-2 py-0.5 font-medium text-fg-2">{s.exchange}</span>}
              <span className="rounded-md bg-raised px-2 py-0.5 text-muted">Ngành: {s.industry ?? "—"}</span>
            </div>
          </div>
        </div>
        {/* Giá và biến động ngay cạnh tên mã */}
        <div className="flex flex-col gap-1 border-t border-line pt-3 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-6">
          <span className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1 font-mono tabular-nums">
            <span className={cx("text-3xl leading-9 font-bold", tone(s.change))}>{fmtPrice(s.price)}</span>
            <span className={cx("rounded-md px-2 py-0.5 text-sm font-semibold", toneBg(s.change))}>
              {fmtSignedDec2(s.change)} ({fmtPct2(s.change_pct)})
            </span>
          </span>
          <span className="text-xs text-muted">Đóng cửa phiên {fmtDate(s.as_of)} · nghìn đồng</span>
        </div>
      </div>
      {/* Ba chỉ số chính kiểu hàng Tài sản ròng, Sức mua của màn hình đặt lệnh: nhãn nhỏ, số lớn, vạch dọc ngăn */}
      <dl className="m-0 grid grid-cols-3 gap-x-4 divide-x divide-line xl:flex xl:gap-x-0">
        {[
          { k: "Vốn hóa", v: fmtCompactVnd(s.market_cap, true) },
          { k: "P/E", v: fmtDec2(s.pe) },
          { k: "P/B", v: fmtDec2(s.pb) },
        ].map((m, i) => (
          <div key={m.k} className={cx("flex min-w-0 flex-col justify-center pl-4 xl:px-6", i === 0 && "pl-0 xl:pl-0", i === 2 && "xl:pr-0")}>
            <dt className="text-xs whitespace-nowrap text-muted">{m.k}</dt>
            <dd className="m-0 mt-0.5 truncate font-mono text-xl leading-tight font-semibold text-fg tabular-nums sm:text-2xl">{m.v}</dd>
          </div>
        ))}
      </dl>
    </header>
  );
}

/** Đường nhỏ 8 kỳ, tự co theo khung; thiếu số thì đứt đoạn. */
function Sparkline({ values, label, className }: { values: (number | null)[]; label: string; className?: string }) {
  const nums = values.filter((v): v is number => v != null);
  if (nums.length < 2) return <div aria-hidden="true" className="h-8" />;
  const lo = Math.min(...nums);
  const span = Math.max(...nums) - lo || 1;
  const step = 100 / Math.max(1, values.length - 1);
  const segs: string[][] = [[]];
  values.forEach((v, i) => {
    if (v == null) { if (segs[segs.length - 1].length) segs.push([]); return; }
    segs[segs.length - 1].push(`${(i * step).toFixed(2)},${(28 - ((v - lo) / span) * 24).toFixed(2)}`);
  });
  return (
    <svg role="img" aria-label={label} viewBox="0 0 100 32" preserveAspectRatio="none" className={cx("h-8 w-full", className)}>
      {segs.filter((s) => s.length > 1).map((s) => (
        <polyline key={s[0]} points={s.join(" ")} fill="none" stroke="currentColor" strokeWidth="2"
          vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
      ))}
    </svg>
  );
}

/** Thẻ Bức tranh nhanh: phần trên bấm mở tab chi tiết, dưới là nhãn bài học (nút riêng, không lồng trong nút thẻ). */
function PictureCard({ id, title, target, onOpen, spark, sparkLabel, sparkClass, headline, headlineClass, caption, children }: {
  /** id thẻ, khớp bảng hình -> bài `FUNDAMENTAL_CHARTS` của server */
  id: string;
  title: string; target: OverviewTarget; onOpen: (t: OverviewTarget) => void;
  spark: (number | null)[] | null; sparkLabel: string; sparkClass: string;
  /** số lớn nhất của thẻ, và dòng chú thích ngay dưới */
  headline: React.ReactNode; headlineClass?: string; caption: string; children: React.ReactNode;
}) {
  return (
    <div id={id} className="flex min-w-0 flex-col rounded-xl border border-line bg-sunken transition-colors hover:border-line-strong">
      <button type="button" onClick={() => onOpen(target)} aria-label={`${title}: mở chi tiết`}
        className="group flex min-w-0 flex-1 cursor-pointer flex-col gap-3 rounded-xl px-4 pt-4 pb-3 text-left focus-visible:outline-2 focus-visible:outline-pos">
        <span className="flex items-center justify-between gap-2 text-xs font-semibold tracking-wide text-fg-2 uppercase">
          {title}
          <span aria-hidden="true" className="text-sm text-muted transition-transform group-hover:translate-x-0.5">›</span>
        </span>
        <span className="flex flex-col gap-0.5">
          <span className={cx("font-mono text-2xl leading-8 font-semibold tabular-nums", headlineClass ?? "text-fg")}>{headline}</span>
          <span className="text-xs text-muted">{caption}</span>
        </span>
        {spark ? <Sparkline values={spark} label={sparkLabel} className={sparkClass} /> : <span aria-hidden="true" className="h-8" />}
        <span className="flex min-h-16 flex-col gap-1 border-t border-line pt-2.5 text-sm">{children}</span>
      </button>
      <div className="flex h-10 items-center px-4 pb-2.5"><ChartLesson chart={id} /></div>
    </div>
  );
}

function Line({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <span className="flex items-baseline justify-between gap-2">
      <span className="truncate text-xs text-muted">{label}</span>
      <span className="font-mono font-semibold whitespace-nowrap text-fg tabular-nums">{children}</span>
    </span>
  );
}

function Pictures({ o, onOpen }: { o: FinancialOverview | null; onOpen: (t: OverviewTarget) => void }) {
  if (o == null) {
    return (
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {["Tăng trưởng", "Biên lợi nhuận", "Hiệu quả vốn", "Sức khỏe"].map((t) => (
          <div key={t} className="flex min-h-32 flex-col gap-2 rounded-lg bg-sunken px-3 py-3">
            <span className="text-xs font-semibold text-fg-2">{t}</span>
            <span className="text-sm text-muted">Chưa có số liệu</span>
          </div>
        ))}
      </div>
    );
  }
  const sp = o.spark;
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <PictureCard id="ov-growth" title="Tăng trưởng" target="ket-qua-kinh-doanh" onOpen={onOpen}
        spark={sp.map((x) => x.revenue)} sparkLabel="Doanh thu từng kỳ" sparkClass="text-fin-revenue"
        headline={<>{fmtTy(o.revenue_ttm)} <span className="text-sm font-medium text-muted">tỷ</span></>} caption="Doanh thu 12 tháng">
        <Line label="So với cùng kỳ"><span className={tone(o.revenue_ttm_yoy)}>{fmtPct(o.revenue_ttm_yoy)}</span></Line>
        <Line label="Lợi nhuận so với cùng kỳ"><span className={tone(o.profit_ttm_yoy)}>{fmtPct(o.profit_ttm_yoy)}</span></Line>
      </PictureCard>
      <PictureCard id="ov-margin" title="Biên lợi nhuận" target="ket-qua-kinh-doanh" onOpen={onOpen}
        spark={sp.map((x) => x.gross_margin)} sparkLabel="Biên lợi nhuận gộp từng kỳ" sparkClass="text-fin-profit"
        headline={fmtRate(o.gross_margin_ttm)} caption="Biên lợi nhuận gộp 12 tháng">
        <Line label="Cùng kỳ năm trước">{fmtRate(o.gross_margin_ttm_year_ago)}</Line>
        <Line label="Biên ròng">{fmtRate(o.net_margin_ttm)}</Line>
      </PictureCard>
      <PictureCard id="ov-efficiency" title="Hiệu quả vốn" target="suc-khoe" onOpen={onOpen}
        spark={sp.map((x) => x.roe)} sparkLabel="ROE từng kỳ" sparkClass="text-fin-equity"
        headline={fmtRate(o.roe)} caption="ROE (lợi nhuận / vốn chủ)">
        <Line label="ROA">{fmtRate(o.roa)}</Line>
      </PictureCard>
      <PictureCard id="ov-health" title="Sức khỏe" target="suc-khoe" onOpen={onOpen}
        spark={sp.map((x) => x.liabilities_to_equity)} sparkLabel="Nợ phải trả trên vốn chủ từng kỳ" sparkClass="text-fin-liab-short"
        headline={o.flagged.length} headlineClass={o.flagged.length ? "text-event" : "text-fg"}
        caption={o.flagged.length ? "Dấu hiệu cần đọc kỹ" : "Không có dấu hiệu cần đọc kỹ"}>
        {o.flagged.length > 0 && <span className="line-clamp-2 text-xs text-fg-2">{o.flagged.join(" · ")}</span>}
        <Line label="Nợ / vốn chủ">{fmtTimes(o.liabilities_to_equity)}</Line>
        <Line label="Thanh toán hiện hành">{fmtTimes(o.current_ratio)}</Line>
      </PictureCard>
    </div>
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
        {finError && <p role="alert" className="m-0 rounded-lg border border-neg/40 bg-neg/10 px-3 py-2 text-sm text-neg">{finError}</p>}
        {finError ? null : loadingFin ? (
          <div aria-hidden="true" className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {[0, 1, 2, 3].map((i) => <div key={i} className="h-[270px] animate-pulse rounded-xl bg-sunken" />)}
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
      <p className="m-0 text-xs text-muted">
        Bấm một thẻ Bức tranh nhanh để mở tab chi tiết. &quot;12 tháng&quot; là tổng 4 quý gần nhất, so với 4 quý liền trước đó.
        Giá và chỉ số giao dịch từ nến ngày đã điều chỉnh. Số liệu chỉ để tham khảo, không phải khuyến nghị mua bán.
      </p>
    </div>
  );
}
