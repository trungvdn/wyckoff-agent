import { memo, useMemo, useState, type PointerEvent } from "react";
import { fmtBoardPrice, fmtClockVN, fmtInt, fmtPct2 } from "@/lib/format";
import type { DemoQuote } from "./landingData";
import { DemoNote } from "./parts";

// Chuỗi giá minh họa trong phiên, điểm cuối lấy từ bảng giá.
const paths: Record<string, number[]> = {
  HPG: [26.5,26.65,26.6,26.85,26.8,26.95,26.7,26.75,26.6,26.85,27,26.95,27.35,27.2,27.4,27.3,27.6,27.7,27.5,27.55,27.3,27.45,27.4,27.6,27.85,27.8,28.1,27.95,28,28.25,28.15,28.3],
  FPT: [128,127.6,127.8,127,127.5,128,127.8,128.6,129,128.8,129.6,129.3,130.4,131,130.6,131.4,131.2,130.8,130.1,130.5,129.9,130.7,131,130.6,131.2,131.6,131.4],
  VCB: [92,92.4,92.1,92.5,93,92.6,92.7,92.3,92.5,92.1,91.7,91.9,91.4,91.6,91,91.3,91.1,91.8,92.2,92.1,92.6,92.3,92.4],
  MWG: [61.2,61.5,61.3,61.4,61,60.8,61,60.5,60.6,60.2,60.4,60.1,60.6,60.7,60.5,60.8,60.3,60,60.2,59.9,59.6,59.7,59.5,59.9],
};

// Khối lượng và bóng nến dựng sẵn cho bản thử, không dùng để phân tích.
const volumes = [44, 26, 21, 34, 23, 27, 41, 24, 31, 22, 35, 28, 64, 37, 26, 31, 43, 39, 49, 23, 58, 26, 19, 38, 66, 27, 51, 38, 32, 48, 37, 63, 78];

// Nến một phút từ 09:15 giờ Việt Nam, thời gian cố định để máy chủ và trình duyệt khớp nhau.
const times = volumes.map((_, i) => fmtClockVN(new Date(Date.UTC(2026, 11, 11, 2, 15 + i))));

function candles(quote: DemoQuote) {
  const closes = [...paths[quote.symbol], quote.price];
  const tick = quote.price < 50 ? 0.05 : 0.1;
  return closes.map((close, i) => {
    const open = closes[i - 1] ?? quote.ref;
    return {
      open, close,
      high: Math.min(quote.ceiling, Math.max(open, close) + tick * (1 + i % 2)),
      low: Math.max(quote.floor, Math.min(open, close) - tick * (1 + i % 3)),
      volume: volumes[i] * 1000,
    };
  });
}

// Dùng lại dữ liệu khi rà qua nến và khi điều chỉnh khối lượng đặt lệnh.
export const QuoteChart = memo(function QuoteChart({ quote }: { quote: DemoQuote }) {
  const [cursor, setCursor] = useState<number | null>(null);
  const bars = useMemo(() => candles(quote), [quote]);
  const last = bars.length - 1;
  const index = cursor ?? last;
  const bar = bars[index];
  const low = Math.min(...bars.map(b => b.low));
  const high = Math.max(...bars.map(b => b.high));
  const step = 480 / bars.length;
  const x = (i: number) => (i + 0.5) * step;
  const y = (price: number) => 8 + 102 * (high - price) / (high - low);
  function inspect(e: PointerEvent<SVGSVGElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const i = Math.floor((e.clientX - rect.left) * bars.length / rect.width);
    setCursor(Math.max(0, Math.min(last, i)));
  }
  const tone = quote.pct < 0 ? "text-neg" : quote.pct ? "text-pos" : "text-ref";
  const readout = `${times[index]}, mở ${fmtBoardPrice(bar.open)}, cao ${fmtBoardPrice(bar.high)}, thấp ${fmtBoardPrice(bar.low)}, đóng ${fmtBoardPrice(bar.close)}, khối lượng ${fmtInt(bar.volume)}`;

  return (
    <div className="border-b border-line px-4 pt-3">
      <div className="flex items-center gap-2 text-sm font-bold">
        {quote.symbol}
        <span className="hidden text-xs font-medium text-muted sm:inline">{quote.name}</span>
        <span className={`font-mono text-lg ${tone}`}>
          {fmtBoardPrice(quote.price)}
        </span>
        <span className={`font-mono text-xs ${tone}`}>{quote.pct ? fmtPct2(quote.pct) : "0,00%"}</span>

        <DemoNote className="ml-auto" />
      </div>
      <div className="p2p-chart relative my-1 mr-12 rounded-sm focus-visible:outline-2 focus-visible:outline-path-4"
        tabIndex={0} role="slider" aria-label={`Nến giá và khối lượng ${quote.symbol} minh họa`}
        aria-valuemin={1} aria-valuemax={bars.length} aria-valuenow={index + 1} aria-valuetext={readout}
        onBlur={() => setCursor(null)}
        onKeyDown={e => {
          const keys: Record<string, number | null> = {
            ArrowDown: Math.max(0, index - 1), ArrowUp: Math.min(last, index + 1),
            ArrowLeft: Math.max(0, index - 1), ArrowRight: Math.min(last, index + 1),
            Home: 0, End: last, Escape: null,
          };
          if (Object.hasOwn(keys, e.key)) {
            e.preventDefault();
            setCursor(keys[e.key]);
          }
        }}>
        <svg viewBox="0 0 480 154" preserveAspectRatio="none" aria-hidden="true"
          className={`h-full w-full cursor-crosshair touch-pan-y ${tone}`}
          onPointerMove={inspect} onPointerDown={inspect}
          onPointerUp={e => { if (e.pointerType !== "mouse") setCursor(null); }}
          onPointerLeave={e => { if (e.pointerType === "mouse") setCursor(null); }}
          onPointerCancel={() => setCursor(null)}>
          <path d="M0 8H480 M0 59H480 M0 110H480 M120 0V154 M240 0V154 M360 0V154" stroke="var(--color-line)" strokeDasharray="3 4" />
          <path d={`M0 ${y(quote.ref)}H480`} stroke="var(--color-ref)" strokeDasharray="2 5" opacity=".5" />
          {bars.map((b, i) => (
            <g key={i} className={b.close >= b.open ? "text-pos" : "text-neg"} fill="currentColor">
              <path d={`M${x(i)} ${y(b.high)}V${y(b.low)}`} stroke="currentColor" vectorEffect="non-scaling-stroke" />
              <rect x={x(i) - step * .32} y={y(Math.max(b.open, b.close))} width={step * .64}
                height={Math.max(1.5, Math.abs(y(b.open) - y(b.close)))} rx="1" />
              <rect x={x(i) - step * .32} y={154 - b.volume / 2400} width={step * .64}
                height={b.volume / 2400} opacity={i === cursor ? 1 : .42} />
            </g>
          ))}
          <path d={`M0 ${y(bar.close)}H480`} stroke={cursor === null ? "currentColor" : "var(--color-fg-2)"} strokeDasharray="4 4" opacity=".65" />
          <circle cx={x(index)} cy={y(bar.close)} r="4" fill="currentColor" stroke="var(--color-surface)" strokeWidth="1.5" />
          {cursor !== null && <path d={`M${x(index)} 0V154`} stroke="var(--color-fg-2)" strokeDasharray="4 3" />}
        </svg>
        {cursor !== null && (
          <div aria-hidden="true" className={`pointer-events-none absolute top-0 hidden rounded-lg sm:block border border-line bg-surface/95 px-2 py-1 font-mono text-[11px] leading-4 shadow-lg ${index > last / 2 ? "left-0" : "right-0"}`}>
            <b>{times[index]}</b>
            <div>Mở {fmtBoardPrice(bar.open)} · Đóng {fmtBoardPrice(bar.close)}</div>
            <div>Cao {fmtBoardPrice(bar.high)} · Thấp {fmtBoardPrice(bar.low)}</div>
            <div>KL {fmtInt(bar.volume)}</div>
          </div>
        )}
        {[high, quote.ref, low].map((price, i) => Math.abs(y(price) - y(bar.close)) > 20 &&
          (i !== 1 || Math.min(y(price) - 8, 110 - y(price)) > 20) && (
            <span key={i} className="absolute left-full ml-1 -translate-y-1/2 font-mono text-[10px] text-muted"
              style={{ top: `${100 * y(price) / 154}%` }}>{fmtBoardPrice(price)}</span>
          ))}
        <span className="absolute left-full ml-1 -translate-y-1/2 rounded bg-fg px-1 font-mono text-[11px] font-bold text-bg"
          style={{ top: `${100 * y(bar.close) / 154}%` }}>{fmtBoardPrice(bar.close)}</span>
      </div>
      <div aria-hidden="true" className="mr-12 flex justify-between pb-1 font-mono text-[11px] text-muted">
        <span>{index === 0 ? "1 phút" : times[0]}</span>
        <span className={cursor === null ? "" : "font-semibold text-path-4"}>{cursor === null ? "1 phút" : times[index]}</span>
        <span>{cursor === last ? "1 phút" : times[last]}</span>
      </div>
      <div className="hidden justify-between pb-2 font-mono text-xs text-muted sm:flex" aria-hidden="true">
        {Object.entries({ O: bar.open, H: bar.high, L: bar.low, C: bar.close, KL: bar.volume }).map(([label, value]) => (
          <span key={label}>{label} <b className="text-fg-2">{label === "KL" ? fmtInt(value) : fmtBoardPrice(value)}</b></span>
        ))}
      </div>
      <div className="flex min-h-7 items-center justify-between pb-2 text-xs leading-5 text-muted sm:hidden">
        {cursor !== null ? ([
          ["O", bar.open], ["H", bar.high], ["L", bar.low], ["C", bar.close],
        ] as const).map(([label, price]) => (
          <span key={label} className="font-mono text-[11px] leading-5">{label} <b className="text-fg">{fmtBoardPrice(price)}</b></span>
        )) : <>
          <span>Trần <b className="font-mono text-ceiling">{fmtBoardPrice(quote.ceiling)}</b></span>
          <span>Sàn <b className="font-mono text-floor">{fmtBoardPrice(quote.floor)}</b></span>
          <span>KL <b className="font-mono text-fg">{fmtInt(bar.volume)}</b></span>
        </>}
      </div>
    </div>
  );
});
