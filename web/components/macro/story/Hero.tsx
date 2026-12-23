"use client";

// Màn đầu của Tổng quan vĩ mô: bên trái là kết luận bằng lời (server chọn theo quy tắc cố định, wyckoff/macro_story.py),
// bên phải là biểu đồ chứng minh. Việt Nam: đường đi của tăng trưởng và lạm phát, kéo thanh để tua lại từng quý. Thế giới:
// vị trí của từng chỉ số trong 5 năm. Vị trí cao hay thấp không có nghĩa tốt hay xấu nên chỉ dùng một màu.
import { useMemo, useState, type PointerEvent, type MouseEvent, type ReactNode } from "react";
import { cx } from "@/components/ui/Card";
import { fmtDate, fmtDec2 } from "@/lib/format";
import { macroPeriod } from "@/lib/macro";
import { WORLD_GROUPS, worldPeriod, worldValue } from "@/lib/macroWorld";
import type { WorldGroup, WorldMetric } from "@/lib/macroWorld";
import type { MacroFreq, MacroStory } from "@/lib/types";
import { ChartEmpty, Tx, linePath, niceTicks, tickText, useWidth } from "./kit";

export function Hero({ story, rid, extra, chart }: { story: MacroStory; rid: string; extra?: ReactNode; chart: ReactNode }) {
  return (
    <section aria-labelledby={`${rid}-hero-h`} className="grid min-w-0 grid-cols-1 items-center gap-x-12 gap-y-8 wide:grid-cols-[minmax(0,5fr)_minmax(0,8fr)]">
      <div className="flex min-w-0 flex-col gap-4">
        <h2 id={`${rid}-hero-h`} className="m-0 text-[40px] leading-[1.12] font-semibold tracking-tight text-balance text-fg tabular-nums max-sm:text-[30px] wide:max-xl:text-[34px]">{story.headline}</h2>
        <p className="m-0 max-w-[60ch] text-[17px] leading-relaxed text-fg-2 tabular-nums max-sm:text-base">{story.lead}</p>
        {story.moves && <p className="m-0 max-w-[60ch] text-[15px] leading-relaxed text-fg-2 tabular-nums">{story.moves}</p>}
        {story.caveat && <p className="m-0 text-sm text-notice-warn tabular-nums">{story.caveat}</p>}
        {extra}
      </div>
      <div className="min-w-0 rounded-xl bg-surface p-6 max-sm:p-4">{chart}</div>
    </section>
  );
}

function PanelHead({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="mb-4 flex flex-col gap-1">
      <h3 className="m-0 text-base font-semibold text-fg">{title}</h3>
      <p className="m-0 text-[13px] leading-snug text-muted">{children}</p>
    </div>
  );
}

// ---------------------------------------------------------------- Việt Nam: đường đi của tăng trưởng và lạm phát

export function GrowthPath({ path }: { path: MacroStory["path"] }) {
  const [ref, w] = useWidth();
  const n = path?.points.length ?? 0;
  const [picked, setPicked] = useState<number | null>(null);
  const qi = Math.min(picked ?? n - 1, n - 1);
  if (!path || n < 3) {
    return <><PanelHead title="Đường đi của tăng trưởng và lạm phát">Mỗi điểm là một quý.</PanelHead>
      <ChartEmpty className="h-[380px] max-sm:h-[320px]">Cần ít nhất ba quý liền nhau có đủ GDP và CPI để vẽ đường đi.</ChartEmpty></>;
  }
  const { points, median } = path;
  const name = (i: number) => macroPeriod(points[i].period, "Q");
  const now = points[qi];
  const read = `${name(qi)}: GDP ${fmtDec2(now.gdp)}%, CPI ${fmtDec2(now.cpi)}%`;
  const h = w < 500 ? 320 : 380, L = 36, R = 16, T = 26, B = 42;
  const gx = niceTicks(Math.min(...points.map((p) => p.gdp), median.gdp), Math.max(...points.map((p) => p.gdp), median.gdp), w < 500 ? 4 : 5);
  const gy = niceTicks(Math.min(...points.map((p) => p.cpi), median.cpi), Math.max(...points.map((p) => p.cpi), median.cpi), 4);
  const span = (t: number[]) => t[t.length - 1] - t[0] || 1;
  const X = (v: number) => L + ((v - gx.ticks[0]) / span(gx.ticks)) * (w - L - R);
  const Y = (v: number) => h - B - ((v - gy.ticks[0]) / span(gy.ticks)) * (h - T - B);
  const pts = points.map((p) => [X(p.gdp), Y(p.cpi)] as [number, number]);
  // nhãn quý đầu và quý đang xem: đặt phía còn trống (trong khung), tránh đè đoạn đường kế bên
  const label = (i: number, strong: boolean) => {
    const [x, y] = pts[i], near = pts[i === 0 ? 1 : i - 1];
    const up = near[1] >= y ? y - 14 > T : y + 24 > h - B;
    const a = x > w - 90 ? "end" : x < L + 40 ? "start" : "middle";
    return <Tx halo x={x} y={up ? y - 14 : y + 24} a={a} bold={strong} tone={strong ? "fill-fg" : "fill-fg-2"}>{name(i)}</Tx>;
  };
  return (
    <>
      <PanelHead title={`Đường đi của tăng trưởng và lạm phát qua ${n} quý`}>
        Sang phải là tăng trưởng nhanh hơn, lên trên là lạm phát cao hơn. Nét đứt là trung vị {median.n} quý.
      </PanelHead>
      <div ref={ref} className="h-[380px] max-sm:h-[320px]">
        {w > 0 && (
          <svg width={w} height={h} role="img" aria-label={`Đường đi của GDP và CPI từ ${name(0)} tới ${name(n - 1)}. ${read}. Trung vị ${median.n} quý: GDP ${fmtDec2(median.gdp)}%, CPI ${fmtDec2(median.cpi)}%`}>
            {gx.ticks.map((v) => <g key={v}><path d={`M${X(v)} ${T}V${h - B}`} className="stroke-grid" /><Tx x={X(v)} y={h - B + 18} a="middle">{tickText(v, gx.step)}%</Tx></g>)}
            {gy.ticks.map((v) => <g key={v}><path d={`M${L} ${Y(v)}H${w - R}`} className="stroke-grid" /><Tx x={L - 8} y={Y(v) + 4} a="end">{tickText(v, gy.step)}</Tx></g>)}
            <Tx x={0} y={12}>CPI bình quân quý, %</Tx>
            <Tx x={w - R} y={h - 4} a="end">GDP so cùng kỳ</Tx>
            <path d={`M${X(median.gdp)} ${T}V${h - B}M${L} ${Y(median.cpi)}H${w - R}`} strokeDasharray="4 4" className="stroke-faint" />
            <path d={linePath(pts)} fill="none" strokeWidth={2} strokeLinejoin="round" className="stroke-macro-dim" />
            <path d={linePath(pts.slice(0, qi + 1))} fill="none" strokeWidth={2.5} strokeLinejoin="round" className="stroke-macro" />
            {pts.map(([x, y], i) => i !== qi && (
              <circle key={i} cx={x} cy={y} r={4} strokeWidth={2} className={cx("stroke-surface", i < qi ? "fill-macro" : "fill-macro-dim")} />
            ))}
            <circle cx={pts[qi][0]} cy={pts[qi][1]} r={8} strokeWidth={2} className="fill-fg stroke-surface" />
            {qi > 1 && label(0, false)}
            {label(qi, true)}
            {/* vùng bắt chuột rộng hơn chấm; bàn phím dùng thanh tua bên dưới */}
            {pts.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={14} fill="transparent" onPointerEnter={() => setPicked(i)} onClick={() => setPicked(i)} />)}
          </svg>
        )}
      </div>
      <div className="mt-4 flex items-center gap-x-5 gap-y-1 max-sm:flex-wrap">
        <label htmlFor="macro-vn-quarter" className="shrink-0 text-[13px] text-muted">Tua theo quý</label>
        <input id="macro-vn-quarter" type="range" min={0} max={n - 1} step={1} value={qi} aria-valuetext={read} onChange={(e) => setPicked(Number(e.target.value))}
          className="h-8 min-w-0 flex-1 cursor-pointer accent-macro focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-macro" />
        <output htmlFor="macro-vn-quarter" className="w-[15.5rem] shrink-0 text-right text-sm font-medium text-fg tabular-nums max-sm:w-full max-sm:text-left">{read}</output>
      </div>
    </>
  );
}

// ---------------------------------------------------------------- Thế giới: các chỉ số đang đứng ở đâu trong 5 năm

/** Tên ngắn trên biểu đồ; tên đủ hiện ở dòng đọc số khi rê chuột, focus. */
const SHORT: Record<string, string> = {
  us_fed_rate: "Fed", ecb_rate: "ECB", us_3m: "Mỹ 3 tháng", us_2y: "Mỹ 2 năm", us_10y: "Mỹ 10 năm", us_10y2y: "10N trừ 2N", us_10y3m: "10N trừ 3T",
  usd_broad: "Chỉ số USD", eur_usd: "EUR/USD", usd_cny: "USD/CNY", usd_jpy: "USD/JPY", us_unrate: "Thất nghiệp", us_nfp: "Việc làm mới", us_gdp_qoq: "GDP Mỹ",
  us_cpi_yoy: "CPI", us_core_cpi_yoy: "CPI lõi", us_core_pce_yoy: "PCE lõi", brent: "Brent", wti: "WTI", copper: "Đồng", iron_ore: "Quặng sắt", vix: "VIX",
};
const HIGH = 80, LOW = 20;   // cùng mốc với câu kết luận (HIGH, LOW ở wyckoff/macro_story.py)
const REACH = 28;            // px: chạm cách chấm tới mức này vẫn nhận
/** Một chỉ số trên bảng vị trí 5 năm. */
export interface PlaceRow { key: string; name: string; unit: string; freq: MacroFreq; value: number; date: string; group: WorldGroup; pct5y: WorldMetric["pct5y"] }
type Dot = { r: PlaceRow; x: number; y: number; hot: boolean; label: { x: number; y: number; a: "start" | "middle" | "end" } | null };

function layout(rows: PlaceRow[], w: number, narrow: boolean) {
  const L = narrow ? 8 : 172, R = 14, rh = narrow ? 86 : 60;
  const X = (v: number) => L + (v / 100) * (w - L - R);
  const groups = WORLD_GROUPS.map((g) => ({ ...g, rows: rows.filter((r) => r.group === g.key) })).filter((g) => g.rows.length);
  const dots: Dot[] = [];
  groups.forEach((g, gi) => {
    const y = gi * rh + (narrow ? 46 : 32);
    const taken: [number, number][][] = narrow ? [[], [], []] : [[], []];   // khoảng đã có chữ ở hàng trên, hàng dưới, hàng dưới nữa (màn hẹp)
    // chỉ số ở vùng cao, thấp chọn chỗ trước; chữ không còn chỗ thì bỏ (vẫn đọc được khi rê chuột) thay vì đè nhau
    const order = g.rows.map((r) => ({ r, hot: r.pct5y!.pct >= HIGH || r.pct5y!.pct <= LOW })).sort((a, b) => Number(b.hot) - Number(a.hot) || a.r.pct5y!.pct - b.r.pct5y!.pct);
    for (const { r, hot } of order) {
      const x = X(r.pct5y!.pct), tw = (SHORT[r.key] ?? r.name).length * 6.9;
      const a = x - tw / 2 < L ? "start" : x + tw / 2 > w ? "end" : "middle";
      const lx = a === "start" ? Math.max(L, x - 6) : a === "end" ? w : x;
      const x0 = a === "start" ? lx : a === "end" ? lx - tw : lx - tw / 2;
      const lane = taken.findIndex((t) => t.every(([p, q]) => x0 > q + 6 || x0 + tw < p - 6));
      if (lane >= 0) taken[lane].push([x0, x0 + tw]);
      dots.push({ r, x, y, hot, label: lane < 0 ? null : { x: lx, y: lane ? y + 8 + lane * 14 : y - 13, a } });
    }
  });
  return { L, R, rh, X, groups, dots, h: groups.length * rh + 34 };
}

export function PercentileMap({ rows: all, onPick }: { rows: PlaceRow[]; onPick: (k: string) => void }) {
  const [ref, w] = useWidth();
  const [on, setOn] = useState<string | null>(null);
  const rows = useMemo(() => all.filter((r) => r.pct5y), [all]);
  const narrow = w < 500;
  const m = useMemo(() => (w > 0 ? layout(rows, w, w < 500) : null), [rows, w]);
  if (!rows.length) {
    return <><PanelHead title="Các chỉ số đang đứng ở đâu so với 5 năm qua">0 là thấp nhất, 100 là cao nhất.</PanelHead>
      <ChartEmpty className="h-[394px]">Chưa chỉ số nào đủ 5 năm số liệu để xếp vị trí.</ChartEmpty></>;
  }
  const cur = rows.find((r) => r.key === on);
  // Chấm gần con trỏ nhất trong hàng: hai chấm có thể sát nhau hơn đầu ngón tay, vùng bấm riêng từng chấm sẽ đè lên nhau
  const nearest = (e: PointerEvent<SVGSVGElement> | MouseEvent<SVGSVGElement>): string | null => {
    const box = e.currentTarget.getBoundingClientRect(), x = e.clientX - box.left, y = e.clientY - box.top;
    let best: { key: string; d: number } | null = null;
    for (const p of m?.dots ?? []) {
      const d = Math.abs(p.x - x);
      if (Math.abs(p.y - y) <= REACH && d <= REACH && (!best || d < best.d)) best = { key: p.r.key, d };
    }
    return best?.key ?? null;
  };
  return (
    <>
      <PanelHead title={`${rows.length} chỉ số đang đứng ở đâu so với 5 năm qua`}>
        0 là thấp nhất, 100 là cao nhất trong 5 năm. Chấm to màu xanh là từ {HIGH} trở lên hoặc từ {LOW} trở xuống. Bấm một chấm để mở biểu đồ.
      </PanelHead>
      <div ref={ref} className="min-h-[394px] max-sm:min-h-[550px]">
        {m && (
          <svg width={w} height={m.h} role="group" aria-label="Vị trí của từng chỉ số trong 5 năm" className={cx(on && "cursor-pointer")}
            onPointerMove={(e) => setOn(nearest(e))} onPointerLeave={() => setOn(null)}
            onClick={(e) => { const k = e.detail > 0 ? nearest(e) : null; if (k) onPick(k); }}>
            {[0, LOW, 50, HIGH, 100].map((v) => (
              <g key={v}><path d={`M${m.X(v)} 6V${m.h - 28}`} className={v === 50 ? "stroke-line-strong" : "stroke-grid"} />
                <Tx x={m.X(v)} y={m.h - 10} a={v === 0 ? "start" : v === 100 ? "end" : "middle"}>{v}</Tx></g>
            ))}
            {m.groups.map((g, i) => {
              const y = i * m.rh + (narrow ? 46 : 32);
              return <g key={g.key}><path d={`M${m.L} ${y}H${w - m.R}`} className="stroke-line-strong" /><Tx x={0} y={narrow ? i * m.rh + 14 : y + 4} tone="fill-fg-2">{g.label}</Tx></g>;
            })}
            {m.dots.map(({ r, x, y, hot, label }) => (
              <g key={r.key} role="button" tabIndex={0} className="group/dot focus-visible:outline-none"
                aria-label={`${r.name}: ${worldValue(r.value, r.unit, r.key)}, vị trí ${Math.round(r.pct5y!.pct)} trên 100. Mở biểu đồ`}
                onFocus={() => setOn(r.key)} onBlur={() => setOn(null)} onClick={(e) => { if (e.detail === 0) onPick(r.key); /* trình đọc màn hình: không có tọa độ */ }}
                onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onPick(r.key); } }}>
                <circle cx={x} cy={y} r={14} fill="transparent" className="group-focus-visible/dot:stroke-macro" />
                <circle cx={x} cy={y} r={hot ? 7 : 4.5} strokeWidth={2} className={cx("stroke-surface", hot || on === r.key ? "fill-macro" : "fill-faint")} />
                {label && <Tx x={label.x} y={label.y} a={label.a} bold={hot} tone={hot || on === r.key ? "fill-fg" : "fill-muted"}>{SHORT[r.key] ?? r.name}</Tx>}
              </g>
            ))}
          </svg>
        )}
      </div>
      <p aria-live="polite" className="m-0 mt-2 min-h-10 text-[13px] leading-5 text-fg-2 tabular-nums">
        {cur ? <><span className="font-medium text-fg">{cur.name} {worldValue(cur.value, cur.unit, cur.key)}</span>, {worldPeriod(cur.date, cur.freq)}. Cao hơn {Math.round(cur.pct5y!.pct)}% số quan sát từ {fmtDate(cur.pct5y!.first)}.</>
          : <span className="text-muted">10N trừ 2N là lợi suất Mỹ 10 năm trừ 2 năm, 10N trừ 3T là 10 năm trừ 3 tháng.</span>}
      </p>
    </>
  );
}
