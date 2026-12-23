"use client";

// Xu hướng trung hạn: các mốc kỹ thuật trên một thước giá, điều kiện để nhãn xu hướng đổi, thanh khoản và lịch công bố vĩ mô.
// Quy tắc đặt nhãn cố định theo SMA (`/api/market`), chưa phải tín hiệu đã kiểm định.
import { CircleCheck, Circle } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { fmtChangePct, fmtDateShort, fmtInt, fmtPrice } from "@/lib/format";
import { loadMarketTab } from "@/lib/marketTabCache";
import type { MacroCalendarEntry, MarketOverview, TrendCondition } from "@/lib/types";
import { Band } from "./chartKit";
import { useSize } from "./parts";
import { TREND } from "./trend";

function PriceRuler({ d, now }: { d: MarketOverview; now: number }) {
  const { ref, w: W } = useSize<HTMLDivElement>();
  const levels = [...(d.levels ?? []).filter((l) => l.id !== "ref").map((l) => ({ id: l.id as string, label: l.label, value: l.value })), { id: "now", label: "Hiện tại", value: now }].sort((a, b) => a.value - b.value);
  if (levels.length < 3) return null;
  const wide = W >= 720;
  const lo = levels[0].value;
  const hi = levels[levels.length - 1].value;
  const X = (v: number) => 56 + ((v - lo) / (hi - lo || 1)) * (W - 112);
  const Y = 84;
  // Mỗi nhãn vào hàng gần thước nhất còn chỗ: trên, dưới, rồi hàng xa hơn; "Hiện tại" chọn trước
  const taken: { row: number; x: number }[] = [];
  const rowOf = new Map<string, number>();
  for (const l of [...levels].sort((a, b) => Number(b.id === "now") - Number(a.id === "now"))) {
    const row = [0, 1, 2, 3].find((r) => !taken.some((t) => t.row === r && Math.abs(t.x - X(l.value)) < 92)) ?? 3;
    taken.push({ row, x: X(l.value) });
    rowOf.set(l.id, row);
  }
  const target = d.levels?.find((l) => l.id === "sma_fast")?.value;
  return (
    <div ref={ref} className="min-w-0">
      {W === 0 ? <Skeleton className="h-[172px]" /> : wide ? (
        <svg width={W} height={172} role="img" aria-label={levels.map((l) => `${l.label} ${fmtPrice(l.value)}`).join(", ")} className="block text-xs tabular-nums">
          <line x1={56} x2={W - 56} y1={Y} y2={Y} strokeWidth={2} className="stroke-line-strong" />
          {target != null && <line x1={X(now)} x2={X(target)} y1={Y} y2={Y} strokeWidth={4} className="stroke-market-median" />}
          {levels.map((l) => {
            const row = rowOf.get(l.id)!;
            const up = row % 2 === 0;
            const far = row > 1 ? 36 : 0;
            const on = l.id === "now";
            const x = X(l.value);
            return (
              <g key={l.id}>
                <line x1={x} x2={x} y1={Y} y2={up ? Y - 14 - far : Y + 14 + far} className={on ? "stroke-fg" : "stroke-line-strong"} />
                <circle cx={x} cy={Y} r={on ? 7 : 4} strokeWidth={2} className={cx("stroke-bg", on ? "fill-fg" : "fill-muted")} />
                <text x={x} y={up ? Y - 36 - far : Y + 28 + far} textAnchor="middle" className={on ? "fill-fg font-semibold" : "fill-muted"}>{l.label}</text>
                <text x={x} y={up ? Y - 20 - far : Y + 45 + far} textAnchor="middle" className={cx("text-[13px] font-semibold", on ? "fill-fg" : "fill-fg-2")}>{fmtPrice(l.value)}</text>
              </g>
            );
          })}
        </svg>
      ) : (
        <ul className="m-0 flex list-none flex-col p-0 text-sm tabular-nums">
          {[...levels].reverse().map((l) => (
            <li key={l.id} className={cx("flex justify-between gap-3 border-t border-line py-2.5", l.id === "now" ? "font-semibold text-fg" : "text-fg-2")}>
              <span>{l.label}</span>
              <span>{fmtPrice(l.value)}{now === d.close && l.id !== "now" ? <span className="ml-2 text-muted">{fmtChangePct(d.levels?.find((x) => x.id === l.id)?.reach_pct)}</span> : null}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Conditions({ title, rows }: { title: string; rows: TrendCondition[] }) {
  return (
    <div className="flex flex-col gap-2.5">
      <h3 className="m-0 text-[15px] font-semibold text-fg">{title}</h3>
      <ul className="m-0 flex list-none flex-col p-0">
        {rows.map((c) => (
          <li key={c.id} className="flex gap-2.5 border-t border-line py-3 text-sm">
            {c.met ? <CircleCheck aria-hidden="true" className="mt-0.5 size-[18px] shrink-0 text-pos" /> : <Circle aria-hidden="true" className="mt-0.5 size-[18px] shrink-0 text-muted" />}
            <span className="flex flex-col gap-0.5">
              <span className="font-medium text-fg">{c.label}</span>
              <span className="text-[13px] text-muted tabular-nums">{fmtPrice(c.value)} so với {fmtPrice(c.threshold)}. {c.met ? "Đã đạt" : `Chưa đạt, còn cách ${fmtPrice(c.gap_points)} điểm`}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

type CalendarRow = MacroCalendarEntry & { region: string };

/** Sáu kỳ công bố gần nhất của hai trang Vĩ mô, dùng chung bộ đệm với tab Vĩ mô (không gọi API thêm khi đã tải trước). */
function UpcomingReleases() {
  const [rows, setRows] = useState<CalendarRow[] | null | "error">(null);
  useEffect(() => {
    let on = true;
    Promise.allSettled([loadMarketTab("vn"), loadMarketTab("world")]).then(([vn, world]) => {
      if (!on) return;
      if (vn.status === "rejected" && world.status === "rejected") { setRows("error"); return; }
      const pick = (r: typeof vn, region: string) => (r.status === "fulfilled" ? r.value.calendar.upcoming.map((x) => ({ ...x, region: x.country ?? region })) : []);
      setRows([...pick(vn, "Việt Nam"), ...pick(world, "Thế giới")].sort((a, b) => (a.local_date ?? a.date).localeCompare(b.local_date ?? b.date)).slice(0, 6));
    });
    return () => { on = false; };
  }, []);
  return (
    <div className="flex flex-col gap-2.5">
      <h3 className="m-0 text-[15px] font-semibold text-fg">Sắp công bố</h3>
      {rows === null ? <div className="flex flex-col gap-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-12" />)}</div>
        : rows === "error" ? <p className="m-0 text-sm text-muted">Chưa tải được lịch công bố. Tải lại trang để thử lại.</p>
        : !rows.length ? <p className="m-0 text-sm text-muted">Chưa có kỳ công bố nào trong thời gian tới.</p> : (
          <ul className="m-0 flex list-none flex-col p-0">
            {rows.map((r) => (
              <li key={`${r.item}${r.date}`} className="grid grid-cols-[52px_minmax(0,1fr)] gap-3 border-t border-line py-2.5 text-sm">
                <span className="font-semibold text-fg tabular-nums">{fmtDateShort(r.local_date ?? r.date)}</span>
                <span className="flex min-w-0 flex-col"><span className="text-fg">{r.name}</span>
                  <span className="text-[13px] text-muted tabular-nums">{r.region}{r.local_time ? `, ${r.local_time}` : r.estimated ? ", ngày ước tính" : ""}</span></span>
              </li>
            ))}
          </ul>
        )}
    </div>
  );
}

export function TrendOutlook({ d, now, tag, liquidity }: { d: MarketOverview; now: number; tag: ReactNode; liquidity: ReactNode }) {
  const kind = d.trend.kind;
  const flip = kind === "uptrend" ? "giảm" : "tăng";
  const f = `SMA${d.sma_periods[0]}`;
  const s = `SMA${d.sma_periods[1]}`;
  const title = !kind ? "Chưa đủ lịch sử để xác định xu hướng"
    : kind === "sideways" ? `Thị trường đi ngang đã ${fmtInt(d.trend.sessions)} phiên`
    : `${TREND[kind].label} đã ${fmtInt(d.trend.sessions)} phiên. Để đổi sang ${flip} cần đủ ba điều kiện`;
  return (
    <Band id="xu-huong" title={title} tag={tag} lead={`Quy tắc cố định theo ${f} và ${s}, tính trên phiên đã đóng. Đây là cách đặt nhãn, chưa phải tín hiệu đã kiểm định.`}>
      <PriceRuler d={d} now={now} />
      <div className="grid grid-cols-1 gap-8 pt-2 wide:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)_minmax(0,0.9fr)] wide:gap-11">
        <div className="flex flex-col gap-7">
          {d.conditions && (kind !== "uptrend") && <Conditions title="Ba điều kiện của xu hướng tăng" rows={d.conditions.up} />}
          {d.conditions && (kind === "uptrend" || kind === "sideways") && <Conditions title="Ba điều kiện của xu hướng giảm" rows={d.conditions.down} />}
        </div>
        {liquidity}
        <UpcomingReleases />
      </div>
    </Band>
  );
}
