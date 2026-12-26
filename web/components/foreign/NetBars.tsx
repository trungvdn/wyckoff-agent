"use client";

// Biểu đồ cột mua bán ròng của khối ngoại theo phiên (#11), dùng ở trang Thị trường và trang cổ phiếu: cột trên đường 0 là
// mua ròng, dưới là bán ròng, nên chiều đọc được bằng vị trí, không chỉ bằng màu. Rê chuột, chạm hoặc phím ← → để xem đủ
// mua, bán, ròng của một phiên; trình đọc màn hình có bảng số.
import { useState, type KeyboardEvent, type PointerEvent } from "react";
import { ChartTip, TipRow } from "@/components/market/chartKit";
import { niceRange, tone, useSize } from "@/components/market/parts";
import { cx } from "@/components/ui/Card";
import { fmtCompactVnd, fmtDate, fmtDateShort, fmtInt, fmtNetVnd, fmtNum2 } from "@/lib/format";
import type { ForeignSession } from "@/lib/types";

const M = { l: 48, r: 4, t: 26, b: 24 };
const LABEL_EVERY = 5;

/** Cột có đầu phía dữ liệu bo tròn, chân phẳng ở đường 0. */
function barPath(x: number, w: number, zero: number, end: number) {
  const r = Math.min(3, w / 2, Math.abs(end - zero));
  const s = end < zero ? 1 : -1;
  return `M${x} ${zero}V${end + s * r}Q${x} ${end} ${x + r} ${end}H${x + w - r}Q${x + w} ${end} ${x + w} ${end + s * r}V${zero}Z`;
}

/** Tiêu đề biểu đồ: có phiên thiếu số nằm giữa các cột thì không gọi là "phiên gần nhất". */
export function netBarsTitle(sessions: ForeignSession[], gap: string | null) {
  const broken = gap != null && sessions.length > 0 && sessions[0].t < gap;
  return broken ? `Giá trị ròng ${fmtInt(sessions.length)} phiên đã có số, thiếu phiên ${fmtDateShort(gap)}` : `Giá trị ròng ${fmtInt(sessions.length)} phiên gần nhất`;
}

export function NetBars({ sessions, label, className }: { sessions: ForeignSession[]; label: string; className?: string }) {
  const { ref, w: W, h: H } = useSize<HTMLDivElement>();
  const [at, setAt] = useState<number | null>(null);
  const n = sessions.length;
  const nets = sessions.map((s) => s.net);
  const lo = Math.min(0, ...nets);
  const hi = Math.max(0, ...nets);
  // Trục một đơn vị cho cả biểu đồ: tỷ đồng, mã giao dịch nhỏ thì triệu đồng
  const unit = Math.max(-lo, hi) >= 1e9 ? { k: 1e9, name: "tỷ đồng" } : { k: 1e6, name: "triệu đồng" };
  const ticks = lo === hi ? [0] : niceRange(lo / unit.k, hi / unit.k, 4);
  const y0 = Math.min(lo / unit.k, ticks[0]);
  const y1 = Math.max(hi / unit.k, ticks.at(-1)!);
  const iw = Math.max(1, W - M.l - M.r);
  const ih = Math.max(1, H - M.t - M.b);
  const span = y1 - y0 || 1;
  const Y = (v: number) => M.t + ((y1 - v) / span) * ih;
  const band = iw / Math.max(1, n);
  const bw = Math.min(24, Math.max(3, band * 0.68));
  const X = (i: number) => M.l + i * band + (band - bw) / 2;
  const zero = Y(0);
  // Phiên khác 0 luôn cao ít nhất 2px để còn thấy chiều mua hay bán cạnh một phiên rất lớn
  const endOf = (net: number) => (net > 0 ? Math.min(zero - 2, Y(net / unit.k)) : Math.max(zero + 2, Y(net / unit.k)));
  const cur = at != null ? sessions[at] : null;

  const point = (e: PointerEvent<HTMLDivElement>) => {
    const i = Math.floor((e.clientX - e.currentTarget.getBoundingClientRect().left - M.l) / band);
    setAt(i >= 0 && i < n ? i : null);
  };
  const key = (e: KeyboardEvent) => {
    if (e.key === "Escape") { setAt(null); return; }
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    const step = e.key === "ArrowLeft" ? -1 : 1;
    setAt((i) => Math.max(0, Math.min(n - 1, (i ?? n - 1 - step) + step)));
  };
  return (
    <div className={cx("relative min-w-0", className)}>
      <div ref={ref} tabIndex={0} role="group" aria-label={`${label}. Phím mũi tên trái, phải để xem từng phiên.`}
        onPointerMove={point} onPointerDown={point} onKeyDown={key} onBlur={() => setAt(null)}
        // Cảm ứng phát pointerleave ngay khi nhấc tay: giữ hộp số lại, chạm ra ngoài hoặc cuộn trang thì đóng
        onPointerLeave={(e) => { if (e.pointerType === "mouse") setAt(null); }} onPointerCancel={() => setAt(null)}
        className="absolute inset-0 touch-pan-y rounded-lg focus-visible:outline-2 focus-visible:outline-pos">
        {W > 0 && H > 0 && (
          <svg width={W} height={H} aria-hidden="true" className="block text-xs tabular-nums">
            <text x={0} y={11} className="fill-muted">{unit.name}</text>
            {ticks.map((v) => (
              <g key={v}>
                <line x1={M.l} x2={W - M.r} y1={Y(v)} y2={Y(v)} className={v === 0 ? "stroke-line-strong" : "stroke-grid"} />
                <text x={M.l - 8} y={Y(v) + 4} textAnchor="end" className="fill-muted">{fmtNum2(v)}</text>
              </g>
            ))}
            {cur && <rect x={M.l + at! * band} y={M.t} width={band} height={ih} className="fill-raised" />}
            {sessions.map((s, i) => s.net === 0
              ? <rect key={s.t} x={X(i)} y={zero - 1} width={bw} height={2} className="fill-ref" />
              : <path key={s.t} d={barPath(X(i), bw, zero, endOf(s.net))} opacity={at == null || at === i ? 1 : 0.45}
                  className={s.net > 0 ? "fill-pos" : "fill-neg"} />)}
            {sessions.map((s, i) => (n - 1 - i) % LABEL_EVERY === 0 && (
              <text key={s.t} x={M.l + (i + 0.5) * band} y={H - 6} textAnchor={i === n - 1 && band < 34 ? "end" : "middle"}
                dx={i === n - 1 && band < 34 ? band / 2 : 0} className="fill-muted">{fmtDateShort(s.t)}</text>
            ))}
          </svg>
        )}
        {cur && (
          <ChartTip x={M.l + (at! + 0.5) * band} y={M.t} w={W}>
            <span className="font-semibold text-fg">Phiên {fmtDate(cur.t)}</span>
            <TipRow label="Mua" value={fmtCompactVnd(cur.buy)} />
            <TipRow label="Bán" value={fmtCompactVnd(cur.sell)} />
            <TipRow label="Ròng" value={fmtNetVnd(cur.net)} className={tone(cur.net)} />
          </ChartTip>
        )}
      </div>
      <table className="sr-only">
        <caption>{label}, {fmtInt(n)} phiên</caption>
        <thead><tr><th scope="col">Phiên</th><th scope="col">Mua</th><th scope="col">Bán</th><th scope="col">Ròng</th></tr></thead>
        <tbody>
          {sessions.map((s) => (
            <tr key={s.t}><th scope="row">{fmtDate(s.t)}</th><td>{fmtCompactVnd(s.buy)}</td><td>{fmtCompactVnd(s.sell)}</td><td>{fmtNetVnd(s.net)}</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
