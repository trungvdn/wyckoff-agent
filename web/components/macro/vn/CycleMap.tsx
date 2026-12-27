"use client";

// Bản đồ chu kỳ tăng trưởng và lạm phát ở Tổng quan Vĩ mô Việt Nam (docs/macro.md#vĩ-mô-20). Trung vị của API chia khung
// thành bốn vùng, gọi tên theo vị trí so với trung vị (nhanh hay chậm, cao hay thấp), không gán tên giai đoạn kinh tế như
// "đình lạm": quy tắc hiện có không đủ căn cứ cho kết luận đó. Vùng của quý đang xem được tô, mũi tên chỉ chiều đi, quý càng
// xa càng mờ. Kéo thanh để tua lại từng quý.
import { useState } from "react";
import { cx } from "@/components/ui/Card";
import { fmtDec2 } from "@/lib/format";
import { macroPeriod } from "@/lib/macro";
import type { MacroStory } from "@/lib/types";
import { ChartEmpty, Tx, niceTicks, tickText, useBox } from "../story/kit";

const TITLE = "Vị trí trong chu kỳ tăng trưởng và lạm phát";
const L = 34, R = 10, T = 26, B = 42;
/** Miền trục: chừa 12% mỗi đầu để điểm ngoài cùng không nằm trên mép khung. */
const domain = (vs: number[]): [number, number] => {
  const lo = Math.min(...vs), hi = Math.max(...vs), pad = (hi - lo) * 0.12 || 0.5;
  return [lo - pad, hi + pad];
};
const inside = ([lo, hi]: [number, number], count: number) => {
  const { ticks, step } = niceTicks(lo, hi, count);
  return { ticks: ticks.filter((v) => v > lo && v < hi), step };
};
const word = (a: number, b: number, up: string, down: string, same: string) => (a > b ? up : a < b ? down : same);

/** Mũi tên đặt tại `at` (0–1) trên đoạn p -> q, xoay theo chiều đi. */
function Arrow({ p, q, at, size, opacity }: { p: [number, number]; q: [number, number]; at: number; size: number; opacity: number }) {
  const x = p[0] + (q[0] - p[0]) * at, y = p[1] + (q[1] - p[1]) * at, deg = (Math.atan2(q[1] - p[1], q[0] - p[0]) * 180) / Math.PI;
  return <path d={`M${size} 0L${-size * 0.8} ${size * 0.8}L${-size * 0.35} 0L${-size * 0.8} ${-size * 0.8}Z`} transform={`translate(${x} ${y}) rotate(${deg})`} opacity={opacity} className="fill-macro" />;
}

export function CycleMap({ path, rid }: { path: MacroStory["path"]; rid: string }) {
  const [ref, { w, h }] = useBox();
  const n = path?.points.length ?? 0;
  const [picked, setPicked] = useState<number | null>(null);
  const qi = Math.min(picked ?? n - 1, n - 1);
  const frame = "flex min-w-0 flex-col rounded-xl bg-surface p-5 max-sm:p-4";
  if (!path || n < 3) {
    return (
      <section aria-labelledby={`${rid}-cyc-h`} className={frame}>
        <h2 id={`${rid}-cyc-h`} className="m-0 mb-4 text-lg leading-snug font-semibold text-fg">{TITLE}</h2>
        <ChartEmpty className="min-h-[380px] flex-1 max-sm:min-h-[320px]">Cần ít nhất ba quý liền nhau có đủ GDP và CPI để vẽ đường đi.</ChartEmpty>
      </section>
    );
  }
  const { points, median } = path;
  const name = (i: number) => macroPeriod(points[i].period, "Q");
  const now = points[qi], prev = qi > 0 ? points[qi - 1] : null;
  const fast = now.gdp >= median.gdp, hot = now.cpi >= median.cpi;
  const read = `${name(qi)}: GDP ${fmtDec2(now.gdp)}%, CPI ${fmtDec2(now.cpi)}%`;
  const place = `${name(qi)} nằm ở vùng tăng ${fast ? "nhanh" : "chậm"}, lạm phát ${hot ? "cao" : "thấp"}.`;
  const move = prev && `So với ${name(qi - 1)}: ${word(now.gdp, prev.gdp, "GDP tăng nhanh hơn", "GDP tăng chậm hơn", "GDP giữ nhịp")}, CPI bình quân ${word(now.cpi, prev.cpi, "cao hơn", "thấp hơn", "không đổi")}.`;

  const right = w - R, base = h - B;
  const dx = domain([...points.map((p) => p.gdp), median.gdp]), dy = domain([...points.map((p) => p.cpi), median.cpi]);
  const gx = inside(dx, w < 500 ? 4 : 5), gy = inside(dy, 4);
  const X = (v: number) => L + ((v - dx[0]) / (dx[1] - dx[0])) * (right - L);
  const Y = (v: number) => base - ((v - dy[0]) / (dy[1] - dy[0])) * (base - T);
  const mx = X(median.gdp), my = Y(median.cpi);
  const pts = points.map((p) => [X(p.gdp), Y(p.cpi)] as [number, number]);
  /** Độ đậm của đoạn đi tới quý i: quý đang xem rõ nhất, càng xa càng mờ; quý sau quý đang xem chỉ còn vệt mờ. */
  const fade = (i: number) => (i > qi ? 0.1 : i === qi ? 1 : Math.max(0.16, 0.55 - (qi - i - 1) * 0.07));
  const zones = [
    { fast: false, hot: true, x: L, y: T, w: mx - L, h: my - T }, { fast: true, hot: true, x: mx, y: T, w: right - mx, h: my - T },
    { fast: false, hot: false, x: L, y: my, w: mx - L, h: base - my }, { fast: true, hot: false, x: mx, y: my, w: right - mx, h: base - my },
  ];
  // tên vùng đặt ở góc ngoài; góc đó có đường đi qua thì thử góc khác của cùng vùng
  const trail = pts.slice(1).flatMap((q, k) => Array.from({ length: 25 }, (_, t) => [pts[k][0] + ((q[0] - pts[k][0]) * t) / 24, pts[k][1] + ((q[1] - pts[k][1]) * t) / 24]));
  const corner = (z: (typeof zones)[number]) => {
    const spots = [[z.fast, z.hot], [z.fast, !z.hot], [!z.fast, z.hot], [!z.fast, !z.hot]].map(([end, top]) => ({
      end, x: end ? z.x + z.w - 10 : z.x + 10, y: top ? z.y + 20 : z.y + z.h - 26,
    }));
    const free = (s: (typeof spots)[number]) => { const x0 = s.end ? s.x - 92 : s.x - 8; return trail.every(([x, y]) => x < x0 || x > x0 + 100 || y < s.y - 18 || y > s.y + 24); };
    return spots.find(free) ?? spots[0];
  };
  // nhãn quý đầu và quý đang xem: đặt phía còn trống (trong khung), tránh đè đoạn đường kế bên và đường trung vị
  const label = (i: number, strong: boolean) => {
    const [x, y] = pts[i], near = pts[i === 0 ? 1 : i - 1];
    const up = near[1] >= y ? y - 16 > T : y + 26 > base || Math.abs(y + 22 - my) < 9;
    const a = x > w - 70 ? "end" : x < L + 40 ? "start" : "middle";
    return <Tx halo x={a === "end" ? x + 8 : x} y={up ? y - 16 : y + 26} a={a} bold={strong} tone={strong ? "fill-fg" : "fill-muted"}>{name(i)}</Tx>;
  };
  return (
    <section aria-labelledby={`${rid}-cyc-h`} className={frame}>
      <h2 id={`${rid}-cyc-h`} className="m-0 text-lg leading-snug font-semibold text-fg">{TITLE}</h2>
      <p className="m-0 mt-1.5 min-h-[42px] text-pretty text-[15px] leading-[21px] text-fg-2 tabular-nums 2xl:min-h-[21px] max-sm:min-h-[63px]"><span className="font-semibold text-fg">{place}</span> {move}</p>
      {/* cao theo khung nhóm ngành bên cạnh; svg đặt tuyệt đối để không giữ khung lại ở chiều cao cũ */}
      <div ref={ref} className="relative mt-3 min-h-[400px] flex-1 max-sm:min-h-[330px]">
        {w > 0 && (
          <svg width={w} height={h} className="absolute inset-0" role="img" aria-label={`Đường đi của GDP và CPI từ ${name(0)} tới ${name(n - 1)}. ${read}. ${place} Trung vị ${median.n} quý: GDP ${fmtDec2(median.gdp)}%, CPI ${fmtDec2(median.cpi)}%`}>
            {zones.map((z) => {
              const on = z.fast === fast && z.hot === hot;
              const { x, y, end } = corner(z), a = end ? "end" : "start";
              return (
                <g key={`${z.fast}${z.hot}`}>
                  <rect x={z.x} y={z.y} width={Math.max(0, z.w)} height={Math.max(0, z.h)} className={cx("transition-[fill] duration-150", on ? "fill-macro/15" : "fill-sunken")} />
                  <Tx x={x} y={y} a={a} bold tone={on ? "fill-fg" : "fill-muted"}>{z.fast ? "Tăng nhanh" : "Tăng chậm"}</Tx>
                  <Tx x={x} y={y + 16} a={a} bold={on} tone={on ? "fill-fg" : "fill-muted"}>{z.hot ? "Lạm phát cao" : "Lạm phát thấp"}</Tx>
                </g>
              );
            })}
            {gx.ticks.map((v) => <g key={v}><path d={`M${X(v)} ${T}V${base}`} className="stroke-line" strokeOpacity={0.6} /><Tx x={X(v)} y={base + 18} a="middle">{tickText(v, gx.step)}%</Tx></g>)}
            {gy.ticks.map((v) => <g key={v}><path d={`M${L} ${Y(v)}H${right}`} className="stroke-line" strokeOpacity={0.6} /><Tx x={L - 8} y={Y(v) + 4} a="end">{tickText(v, gy.step)}</Tx></g>)}
            <Tx x={0} y={14}>CPI bình quân quý, %</Tx>
            <Tx x={right} y={h - 4} a="end">GDP so cùng kỳ, %</Tx>
            <path d={`M${mx} ${T}V${base}M${L} ${my}H${right}`} strokeDasharray="4 4" className="stroke-faint" />
            {pts.slice(1).map((q, k) => {
              const i = k + 1, p = pts[k], len = Math.hypot(q[0] - p[0], q[1] - p[1]), last = i === qi;
              return (
                <g key={i}>
                  <path d={`M${p[0]} ${p[1]}L${q[0]} ${q[1]}`} fill="none" strokeWidth={last ? 3 : 2} strokeLinecap="round" strokeOpacity={fade(i)} className="stroke-macro" />
                  {i <= qi && len > (last ? 44 : 34) && <Arrow p={p} q={q} at={last ? 1 - 21 / len : 0.55} size={last ? 9 : 5.5} opacity={last ? 1 : fade(i) + 0.15} />}
                </g>
              );
            })}
            {pts.map(([x, y], i) => i !== qi && (
              <g key={i}><circle cx={x} cy={y} r={5} className="fill-surface" /><circle cx={x} cy={y} r={3.5} fillOpacity={Math.min(1, fade(i + (i < qi ? 1 : 0)) + 0.1)} className="fill-macro" /></g>
            ))}
            <circle cx={pts[qi][0]} cy={pts[qi][1]} r={13} className="fill-macro" fillOpacity={0.25} />
            <circle cx={pts[qi][0]} cy={pts[qi][1]} r={7.5} strokeWidth={2} className="fill-fg stroke-surface" />
            {qi > 1 && label(0, false)}
            {label(qi, true)}
            {/* vùng bắt chuột rộng hơn chấm; bàn phím dùng thanh tua bên dưới */}
            {pts.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={14} fill="transparent" onPointerEnter={() => setPicked(i)} onClick={() => setPicked(i)} />)}
          </svg>
        )}
      </div>
      <div className="mt-3 flex items-center gap-x-5 gap-y-1 max-sm:flex-wrap">
        <label htmlFor={`${rid}-quarter`} className="shrink-0 text-[13px] text-muted">Tua theo quý</label>
        <input id={`${rid}-quarter`} type="range" min={0} max={n - 1} step={1} value={qi} aria-valuetext={`${read}. ${place}`} onChange={(e) => setPicked(Number(e.target.value))}
          className="h-8 min-w-0 flex-1 cursor-pointer accent-macro focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-macro" />
        <output htmlFor={`${rid}-quarter`} className="w-[15.5rem] shrink-0 text-right text-sm font-semibold text-fg tabular-nums max-sm:w-full max-sm:text-left">{read}</output>
      </div>
      <p className="m-0 mt-2 text-[13px] leading-relaxed text-muted tabular-nums">
        Bốn vùng chia theo trung vị {median.n} quý: GDP {fmtDec2(median.gdp)}%, CPI {fmtDec2(median.cpi)}%. Đây là vị trí so với chính lịch sử, không phải dự báo.
      </p>
    </section>
  );
}
