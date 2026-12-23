"use client";

// Dải thị trường: bốn ô ngăn bằng đường kẻ, số từ thẻ VN-Index và thanh khoản của trang Thị trường (cùng nguồn nên cùng số).
import type { ReactNode } from "react";
import { MORNING, slot, SPAN } from "@/components/paper/IndexCards";
import { STATE_META, STATE_ORDER, tone } from "@/components/market/parts";
import { TREND } from "@/components/market/trend";
import { cx } from "@/components/ui/Card";
import { fmtChange, fmtChangePct, fmtCompactVnd, fmtDate, fmtDateShort, fmtDec1, fmtInt, fmtRatio, fmtShares } from "@/lib/format";
import { MARKET_HREF } from "@/lib/market";
import type { TodayMarket } from "@/lib/today";
import { MoreLink } from "./parts";

function Cell({ label, value, note, children }: { label: string; value: ReactNode; note: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-3 border-line py-5 max-sm:border-b max-sm:last:border-b-0 sm:odd:border-r sm:odd:pr-6 sm:even:pl-6 sm:nth-[n+3]:border-t">
      <div className="flex min-w-0 flex-col gap-1">
        <h3 className="m-0 text-[13px] font-medium text-muted">{label}</h3>
        <p className="m-0 text-[22px] leading-tight font-semibold tracking-tight text-fg tabular-nums">{value}</p>
      </div>
      <div className="flex min-h-11 flex-col justify-center">{children}</div>
      <p className="m-0 text-[13px] leading-relaxed text-pretty text-fg-2 tabular-nums">{note}</p>
    </div>
  );
}

function Intraday({ m }: { m: TodayMarket }) {
  const pts = m.points;
  if (pts.length < 2) return <p className="m-0 text-[13px] text-muted">Chưa có nến trong phiên.</p>;
  const all = [...pts.map((p) => p.index), ...(m.ref_index != null ? [m.ref_index] : [])];
  const lo = Math.min(...all), span = Math.max(...all) - lo || 1;
  const y = (v: number) => 3 + (1 - (v - lo) / span) * 38;
  const line = pts.map((p) => `${slot(p.t)},${y(p.index).toFixed(1)}`).join(" ");
  const cls = tone(m.change);
  return (
    <svg viewBox={`0 0 ${SPAN} 44`} preserveAspectRatio="none" aria-hidden="true" className={cx("h-11 w-full overflow-visible", cls)}>
      <line x1={MORNING} x2={MORNING} y1="0" y2="44" className="stroke-grid" vectorEffect="non-scaling-stroke" />
      {m.ref_index != null && <line x1="0" x2={SPAN} y1={y(m.ref_index)} y2={y(m.ref_index)} className="stroke-ref" strokeDasharray="3 3" opacity="0.6" vectorEffect="non-scaling-stroke" />}
      <polyline points={line} fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function Breadth({ m }: { m: TodayMarket }) {
  const b = m.breadth;
  // `advances` gồm mã trần, `declines` gồm mã sàn: tách ra để thanh cộng đúng tổng
  const n = { ceiling: b.ceilings, up: b.advances - b.ceilings, unchanged: b.unchanged, down: b.declines - b.floors, floor: b.floors };
  const total = STATE_ORDER.reduce((s, k) => s + n[k], 0);
  if (!total) return <p className="m-0 text-[13px] text-muted">Chưa có số liệu độ rộng.</p>;
  return (
    <div role="img" aria-label={STATE_ORDER.filter((k) => n[k]).map((k) => `${STATE_META[k].label} ${n[k]} mã`).join(", ")} className="flex h-3 gap-0.5">
      {STATE_ORDER.filter((k) => n[k] > 0).map((k) => <span key={k} title={`${STATE_META[k].label}: ${fmtInt(n[k])} mã`} className={cx("h-full min-w-1 rounded-[2px]", STATE_META[k].bar)} style={{ flexGrow: n[k], flexBasis: 0 }} />)}
    </div>
  );
}

function Volume({ liq }: { liq: NonNullable<TodayMarket["liquidity"]> }) {
  const r = liq.ratio_pct;
  if (r == null) return null;
  const top = Math.max(r, 100) * 1.15;      // chừa mép phải để vạch trung bình không dính cuối thanh
  return (
    <div role="img" aria-label={`Bằng ${fmtDec1(r)}% trung bình ${liq.avg_sessions} phiên`} className="relative h-3 rounded-[2px] bg-raised">
      <span className="absolute inset-y-0 left-0 rounded-[2px] bg-market-rest" style={{ width: `${(r / top) * 100}%` }} />
      <span className="absolute -inset-y-1.5 w-0.5 -translate-x-1/2 bg-fg" style={{ left: `${(100 / top) * 100}%` }} />
    </div>
  );
}

function TrendLine({ m }: { m: TodayMarket }) {
  const t = m.trend;
  if (!t || t.sma_fast == null || t.sma_slow == null || m.current_index == null) return null;
  const rows = [{ k: "Chỉ số", v: m.current_index, cls: "bg-fg" }, { k: `SMA${t.sma_periods[0]}`, v: t.sma_fast, cls: "bg-market-rest" }, { k: `SMA${t.sma_periods[1]}`, v: t.sma_slow, cls: "bg-market-median" }];
  const lo = Math.min(...rows.map((x) => x.v)), span = Math.max(...rows.map((x) => x.v)) - lo || 1;
  // Vị trí trên trục là giá trị; chú thích bên dưới xếp theo thứ tự thấp tới cao
  return (
    <div className="flex flex-col gap-3">
      <div aria-hidden="true" className="relative mx-1.5 h-0.5 bg-line-strong">
        {rows.map((x) => <span key={x.k} className={cx("absolute top-1/2 size-3 -translate-1/2 rounded-full border-2 border-bg", x.cls)} style={{ left: `${((x.v - lo) / span) * 100}%` }} />)}
      </div>
      <ul className="m-0 flex list-none flex-wrap justify-between gap-x-3 gap-y-1.5 p-0 text-[13px] leading-none text-muted tabular-nums">
        {rows.toSorted((a, b) => a.v - b.v).map((x) => (
          <li key={x.k} className="flex items-center gap-1.5 whitespace-nowrap"><span aria-hidden="true" className={cx("size-2 rounded-full", x.cls)} />{x.k}<span className="text-fg-2 max-sm:hidden">{fmtRatio(x.v)}</span></li>
        ))}
      </ul>
    </div>
  );
}

export function MarketStrip({ m, today, live }: { m: TodayMarket; today: string; live: boolean }) {
  const liq = m.liquidity;
  const t = m.trend;
  const off = m.day !== today;
  return (
    <section aria-labelledby="thi-truong" className="flex min-w-0 flex-col">
      <div className="flex items-center justify-between gap-4 border-b border-line pb-1">
        <h2 id="thi-truong" className="m-0 text-xl font-semibold tracking-tight text-fg tabular-nums sm:text-[22px]">Thị trường{off && ` phiên ${fmtDateShort(m.day)}`}</h2>
        <MoreLink href={MARKET_HREF}>Xem thị trường</MoreLink>
      </div>
      <div className="grid grid-cols-1 border-b border-line sm:grid-cols-2">
        <Cell label="VN-Index" value={<>{fmtRatio(m.current_index)} <span className={cx("text-[15px]", tone(m.change))}>{fmtChangePct(m.change_pct)}</span></>}
          note={<>{fmtChange(m.change)} điểm so với tham chiếu {fmtRatio(m.ref_index)}.{m.stale && " Số liệu đang chậm."}</>}>
          <Intraday m={m} />
        </Cell>
        <Cell label={`Độ rộng ${m.breadth_basket}`} value={<><span className="text-pos">{fmtInt(m.breadth.advances)}</span> tăng, <span className="text-neg">{fmtInt(m.breadth.declines)}</span> giảm</>}
          note={<>{fmtInt(m.breadth.unchanged)} mã đứng giá, {fmtInt(m.breadth.ceilings)} mã trần, {fmtInt(m.breadth.floors)} mã sàn{m.breadth_session && m.breadth_session !== m.day ? ` (phiên ${fmtDateShort(m.breadth_session)})` : ""}.</>}>
          <Breadth m={m} />
        </Cell>
        <Cell label={live && liq ? `Khối lượng khớp tới ${liq.until}` : "Khối lượng khớp"} value={liq ? fmtShares(liq.volume) : "Chưa có"}
          note={liq?.avg_change_pct != null
            ? <>{liq.avg_change_pct >= 0 ? "Cao hơn" : "Thấp hơn"} {fmtDec1(Math.abs(liq.avg_change_pct))}% so với trung bình {liq.avg_sessions} phiên cùng giờ (vạch đứng).{m.total_value != null && <> Giá trị {fmtCompactVnd(m.total_value, true)}{m.value_estimated && ", ước tính"}.</>}</>
            : "Chưa đủ số liệu để so với trung bình."}>
          {liq && <Volume liq={liq} />}
        </Cell>
        <Cell label="Xu hướng VN-Index" value={t ? TREND[t.kind].label : "Chưa có"}
          note={t ? <>{TREND[t.kind].summary(`SMA${t.sma_periods[0]}`, `SMA${t.sma_periods[1]}`)}{t.since && <> Từ {fmtDate(t.since)}.</>}</> : "Chưa tải được dữ liệu ngày của chỉ số."}>
          <TrendLine m={m} />
        </Cell>
      </div>
    </section>
  );
}
