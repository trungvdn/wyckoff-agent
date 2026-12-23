"use client";

// Ba hình chung một trục quý ở đầu tab Tổng quan (docs/financials.md#tổng-quan): Doanh thu, Biên lợi nhuận gộp, Lợi nhuận sau
// thuế. Đường % so với cùng quý năm trước vẽ đè lên cột, số ghi ngay tại điểm; hai hình cột dùng chung một thang % để độ dốc
// so được với nhau. Rê chuột, chạm hoặc phím mũi tên chọn một quý, cả ba hình cùng hiện số của quý đó. Mọi con số do API
// trả; phép tính ở đây chỉ đổi số sang tọa độ vẽ.
import { useEffect, useRef, useState } from "react";
import { fmtInt, fmtPct, fmtRate, fmtTy, fmtWeight } from "@/lib/format";
import type { IncomePoint } from "@/lib/types";

/** Thang % không giãn quá khoảng này: điểm vượt ra vẽ ở mép kèm mũi tên, số ghi vẫn là số thật. */
const YOY_MIN = -100;
const YOY_MAX = 200;
const NARROW = 480;

type Panel = { key: "revenue" | "gross_margin" | "net_profit"; name: string; color: string; yoy?: "revenue_yoy" | "profit_yoy"; text: (v: number | null) => string };
const PANELS: Panel[] = [
  { key: "revenue", name: "Doanh thu", color: "var(--color-fin-revenue)", yoy: "revenue_yoy", text: (v) => `${fmtTy(v)} tỷ` },
  { key: "gross_margin", name: "Biên lợi nhuận gộp", color: "var(--color-fin-profit)", text: fmtWeight },
  { key: "net_profit", name: "Lợi nhuận sau thuế", color: "var(--color-fin-revenue)", yoy: "profit_yoy", text: (v) => `${fmtTy(v)} tỷ` },
];

/** Các đoạn liền nhau có số, để thiếu số thì đứt đường. */
function runs(values: (number | null)[]): number[][] {
  const out: number[][] = [[]];
  values.forEach((v, i) => { if (v == null) out.push([]); else out[out.length - 1].push(i); });
  return out.filter((r) => r.length > 0);
}

const signed = (v: number, narrow: boolean) => (narrow || Math.abs(v) >= 100 ? `${v > 0 ? "+" : ""}${fmtInt(v)}%` : fmtPct(v));

export function TrendPanels({ points }: { points: IncomePoint[] }) {
  const box = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [picked, setPicked] = useState<number | null>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const n = points.length;
  if (n === 0) return null;
  const at = Math.min(picked ?? n - 1, n - 1);
  const { w: W, h: H } = size;
  const narrow = W < NARROW;
  const slot = W / n;
  const x = (i: number) => slot * (i + 0.5);
  const unit = (H - 28) / 8;
  const tops = [0, unit * 3, unit * 5];
  const heights = [unit * 3, unit * 2, unit * 3];

  const yoys = points.flatMap((p) => [p.revenue_yoy, p.profit_yoy]).filter((v): v is number => v != null);
  const clamp = (v: number) => Math.min(YOY_MAX, Math.max(YOY_MIN, v));
  const yLo = Math.min(0, ...yoys.map(clamp));
  const ySpan = Math.max(Math.max(0, ...yoys.map(clamp)) - yLo, 10);

  const pick = (clientX: number, el: SVGSVGElement) => {
    const r = el.getBoundingClientRect();
    setPicked(Math.min(n - 1, Math.max(0, Math.floor(((clientX - r.left) / Math.max(1, r.width)) * n))));
  };

  return (
    <figure className="m-0 flex h-full flex-col rounded-xl border border-line bg-surface px-3 pt-4 pb-3 sm:px-5">
      <figcaption className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <strong aria-live="polite" className="text-base font-semibold tabular-nums">{points[at].label}</strong>
        <span className="text-[13px] text-muted">Rê chuột, chạm hoặc dùng phím ← →</span>
        <span className="basis-full text-[13px] text-fg-2">
          <span aria-hidden="true" className="mr-1.5 inline-block h-0.5 w-4.5 bg-fin-yoy align-middle" />
          Tăng, giảm so với cùng quý năm trước, nét đứt là mốc 0%
        </span>
      </figcaption>
      <svg
        ref={box} tabIndex={0} role="img"
        aria-label={`Doanh thu, biên lợi nhuận gộp và lợi nhuận sau thuế ${n} quý, ${points[0].label} đến ${points[n - 1].label}. Dùng phím mũi tên để chọn quý`}
        onPointerMove={(e) => pick(e.clientX, e.currentTarget)}
        onPointerDown={(e) => pick(e.clientX, e.currentTarget)}
        onKeyDown={(e) => {
          const step = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
          if (!step) return;
          e.preventDefault();
          setPicked(Math.min(n - 1, Math.max(0, at + step)));
        }}
        className="mt-2 block h-[500px] w-full flex-none cursor-crosshair touch-pan-y rounded-lg tabular-nums outline-offset-4 focus-visible:outline-2 focus-visible:outline-pos lg:flex-1"
      >
        {W > 0 && H > 0 && (
          <>
            <rect x={slot * at} y={0} width={slot} height={H} rx={6} fill="var(--color-raised)" opacity={0.6} />
            {PANELS.map((p, k) => {
              const top = tops[k];
              const base = top + heights[k] - 8;
              const h = heights[k] - (p.yoy ? 46 : 52);
              const values = points.map((q) => q[p.key]);
              const nums = values.filter((v): v is number => v != null);
              const lo = p.yoy ? Math.min(0, ...nums) : Math.min(...nums);
              const hi = p.yoy ? Math.max(0, ...nums) : Math.max(...nums);
              const pad = p.yoy ? 0 : Math.max((hi - lo) * 0.15, 0.5);
              const y = (v: number) => base - ((v - lo + pad) / (hi - lo + 2 * pad || 1)) * h;
              const barW = Math.min(56, slot * 0.72);
              const growth = p.yoy ? points.map((q) => q[p.yoy!]) : [];
              // Số từ 100% trở lên dài hơn bề rộng một quý ở điện thoại: ghi cách một quý, tính từ quý đang chọn (bảng ẩn vẫn đủ số)
              const sparse = growth.some((v) => v != null && signed(v, narrow).length * 7 + 5 > slot);
              const gy = (v: number) => base - h * 0.22 - ((clamp(v) - yLo) / ySpan) * h * 0.42;
              return (
                <g key={p.key}>
                  {k > 0 && <line x1={0} x2={W} y1={top + 2} y2={top + 2} stroke="var(--color-line)" />}
                  <text x={2} y={top + 24} fontSize={13} fill="var(--color-fg-2)">{p.name}</text>
                  <text x={W - 2} y={top + 24} textAnchor="end" fontSize={15} fontWeight={600} fill="var(--color-fg)">{p.text(values[at])}</text>
                  {nums.length === 0 && <text x={W / 2} y={base - h / 2} textAnchor="middle" fontSize={13} fill="var(--color-muted)">Chưa có số liệu</text>}
                  {p.yoy && nums.length > 0 && values.map((v, i) => {
                    if (v == null) return null;
                    const a = Math.min(y(v), y(0));
                    return <rect key={i} x={x(i) - barW / 2} y={a} width={barW} height={Math.max(1, Math.abs(y(v) - y(0)))} rx={3}
                      fill={v < 0 ? "var(--color-neg)" : p.color} opacity={i === at ? 0.75 : 0.35} />;
                  })}
                  {!p.yoy && (
                    <>
                      {runs(values).map((r) => <polyline key={r[0]} points={r.map((i) => `${x(i)},${y(values[i] as number)}`).join(" ")} fill="none" stroke={p.color} strokeWidth={2} />)}
                      {values.map((v, i) => v != null && <circle key={i} cx={x(i)} cy={y(v)} r={i === at ? 5 : 3} fill={p.color} stroke="var(--color-surface)" strokeWidth={2} />)}
                    </>
                  )}
                  {p.yoy && growth.some((v) => v != null) && (
                    <>
                      <line x1={0} x2={W} y1={gy(0)} y2={gy(0)} stroke="var(--color-muted)" strokeOpacity={0.6} strokeDasharray="3 4" />
                      {runs(growth).map((r) => <polyline key={r[0]} points={r.map((i) => `${x(i)},${gy(growth[i] as number)}`).join(" ")} fill="none" stroke="var(--color-fin-yoy)" strokeWidth={2.5} />)}
                      {growth.map((v, i) => v != null && (
                        <g key={i}>
                          <circle cx={x(i)} cy={gy(v)} r={i === at ? 5 : 3.5} fill="var(--color-fin-yoy)" stroke="var(--color-surface)" strokeWidth={2} />
                          {(!sparse || (at - i) % 2 === 0) && <text x={x(i)} y={gy(v) - 9} textAnchor="middle" fontSize={12} fontWeight={i === at ? 700 : 500} fill="var(--color-fg)"
                            stroke="var(--color-surface)" strokeWidth={3} strokeLinejoin="round" paintOrder="stroke">
                            {v > YOY_MAX ? "↑" : v < YOY_MIN ? "↓" : ""}{signed(v, narrow)}
                          </text>}
                        </g>
                      ))}
                    </>
                  )}
                </g>
              );
            })}
            {points.map((p, i) => (
              <text key={p.period} x={x(i)} y={H - 5} textAnchor="middle" fontSize={narrow ? 11 : 12} fontWeight={i === at ? 600 : 400}
                fill={i === at ? "var(--color-fg)" : "var(--color-muted)"}>{narrow ? p.label.replace("/20", "/") : p.label}</text>
            ))}
          </>
        )}
      </svg>
      {/* khung ngoài mới thu được 1px: bảng tự giãn theo nội dung nên đặt sr-only lên bảng làm trang tràn ngang */}
      <div className="sr-only"><table>
        <caption>Doanh thu, biên lợi nhuận gộp, lợi nhuận sau thuế theo quý</caption>
        <thead><tr><th>Quý</th><th>Doanh thu (tỷ)</th><th>So cùng kỳ</th><th>Biên gộp</th><th>Lợi nhuận (tỷ)</th><th>So cùng kỳ</th></tr></thead>
        <tbody>
          {points.map((p) => (
            <tr key={p.period}><th>{p.label}</th><td>{fmtTy(p.revenue)}</td><td>{fmtPct(p.revenue_yoy)}</td><td>{fmtRate(p.gross_margin)}</td>
              <td>{fmtTy(p.net_profit)}</td><td>{fmtPct(p.profit_yoy)}</td></tr>
          ))}
        </tbody>
      </table></div>
    </figure>
  );
}
