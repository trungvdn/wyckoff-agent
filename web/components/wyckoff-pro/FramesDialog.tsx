"use client";

// Hộp Đa khung thời gian (mockup Wyckoff Pro V4): nến ngày, tuần, tháng của `GET /api/analysis/{mã}/frames`. Kỳ cuối chưa kết thúc và khung
// đang phân tích có nhãn riêng; Kiểm chứng lịch sử luôn tính trên khung ngày nên hộp nói rõ, không theo khung đang xem.
import { useEffect, useState } from "react";
import { Skeleton } from "@/components/ui/Skeleton";
import { cx } from "@/components/ui/Card";
import { getProFrames } from "@/lib/api";
import { fmtDate, fmtPct2, fmtPrice, fmtVolume } from "@/lib/format";
import type { ProFrame, ProFrames, Timeframe } from "@/lib/types";
import { dayTone } from "@/lib/dayTone";
import { ProDialog } from "./ProDialog";
import css from "./Pro.module.css";

function MiniCandles({ f }: { f: ProFrame }) {
  const span = f.high - f.low || 1, top = Math.max(...f.bars.map((b) => b.v)) || 1;
  const w = 280 / f.bars.length;
  const y = (v: number) => 8 + (130 * (f.high - v)) / span;
  return (
    <svg viewBox="0 0 280 175" role="img" aria-label={`${f.label}: ${f.bars.length} nến từ ${fmtDate(f.from)} tới ${fmtDate(f.to)}, thấp nhất ${fmtPrice(f.low)}, cao nhất ${fmtPrice(f.high)}`}>
      {[10, 52, 94, 136].map((g) => <path key={g} d={`M0 ${g}h280`} className="stroke-line" />)}
      {f.bars.map((b, i) => {
        const x = w * (i + 0.5), h = (b.v * 25) / top;
        return (
          <g key={b.t} className={b.c >= b.o ? "text-pos" : "text-neg"} fill="currentColor">
            <path d={`M${x} ${y(b.h)}V${y(b.l)}`} stroke="currentColor" />
            <rect x={x - w * 0.32} width={w * 0.64} y={Math.min(y(b.o), y(b.c))} height={Math.max(1, Math.abs(y(b.o) - y(b.c)))} />
            <rect x={x - w * 0.32} width={w * 0.64} y={174 - h} height={h} opacity="0.45" />
          </g>
        );
      })}
    </svg>
  );
}

const TREND: Record<string, [string, string]> = { "Tăng": ["↗", "text-pos"], "Giảm": ["↘", "text-neg"], "Đi ngang": ["→", "text-ref"] };

export function FramesDialog({ symbol, tf, onBacktest, onAsk, onClose }: {
  symbol: string;
  /** Khung đang phân tích ở trang */
  tf: Timeframe;
  onBacktest: () => void; onAsk: () => void; onClose: () => void;
}) {
  const [result, setResult] = useState<{ nonce: number; data?: ProFrames; error?: string } | null>(null);
  const [nonce, setNonce] = useState(0);
  useEffect(() => {
    const ctrl = new AbortController();
    getProFrames(symbol, ctrl.signal).then((data) => setResult({ nonce, data })).catch((err: Error) => { if (err.name !== "AbortError") setResult({ nonce, error: err.message }); });
    return () => ctrl.abort();
  }, [symbol, nonce]);
  const { data, error } = result?.nonce === nonce ? result : {};
  return (
    <ProDialog title={`Đa khung thời gian · ${symbol}`} variant="wide" onClose={onClose}
      sub={data ? `Đến ${fmtDate(data.as_of)} · Nến tuần và tháng tổng hợp từ nến ngày` : "Nến tuần và tháng tổng hợp từ nến ngày"} foot={(
        <>
          <button type="button" onClick={onBacktest} className={css.primary}>Kiểm chứng lịch sử</button>
          <button type="button" onClick={onAsk} className={css.outline}>Hỏi Wyckoff AI</button>
          <span className={cx(css.small, "min-w-0")}>Kiểm chứng lịch sử luôn tính trên khung ngày.</span>
        </>
      )}>
      {data && (
        <p className="m-0"><b className="text-fg">{data.place}</b>{data.range && <> · Vùng giao dịch khung ngày <span className="whitespace-nowrap">{fmtPrice(data.range.support)} – {fmtPrice(data.range.resistance)}</span></>}</p>
      )}
      {error ? (
        <p role="alert" className="my-6"><span className="text-neg">Chưa tải được ba khung: {error}</span> <button type="button" onClick={() => setNonce((n) => n + 1)} className={css.link}>Thử lại</button></p>
      ) : (
        <div className={css.grid3} aria-busy={!data || undefined}>
          {!data ? [0, 1, 2].map((i) => <Skeleton key={i} className="h-[330px]" />) : data.frames.map((f) => (
            <div key={f.tf} className={cx(css.mini, css.frame)} data-current={f.tf === tf || undefined}>
              <div className={css.between}><b>{f.label}</b><b className={dayTone(f.change, f.state)}>{fmtPct2(f.change)}</b></div>
              <div className={css.frameTags}>
                {f.tf === tf && <span className={cx(css.badge, css.climax)}>Khung đang phân tích</span>}
                {f.open !== undefined && <span className={css.badge}>{f.open ? "Kỳ chưa kết thúc" : "Kỳ đã đóng"}</span>}
              </div>
              <MiniCandles f={f} />
              <div className={cx(css.between, css.small)}><span>{fmtDate(f.from)}</span><span>{fmtDate(f.to)}</span></div>
              <div className={cx(css.between, "mt-2")}>Biên độ <b>{fmtPrice(f.low)} – {fmtPrice(f.high)}</b></div>
              <div className={css.between}>KL kỳ cuối{f.open ? " (chưa đủ)" : ""} <b>{fmtVolume(f.volume)}</b></div>
              <div className={css.between}>Xu hướng {f.trend_bars} nến <b className={TREND[f.trend]?.[1]}><span aria-hidden="true">{TREND[f.trend]?.[0]} </span>{f.trend}</b></div>
            </div>
          ))}
        </div>
      )}
      <p className={cx(css.small, "m-0")}>% so với đóng cửa kỳ trước, hoặc giá mở cửa nếu chỉ có một kỳ. Xu hướng so sánh đóng cửa cuối với mở cửa đầu.</p>
    </ProDialog>
  );
}
