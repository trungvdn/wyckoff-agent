"use client";

// Tab Lưu chuyển tiền tệ: tiền từ đâu, chảy đi đâu (bể tiền 3D hoặc dòng chảy phẳng, 12 tháng hoặc riêng quý), tiền kinh doanh so với
// lợi nhuận từng kỳ, ba dòng tiền chung một thang, bảng báo cáo.
import { useState } from "react";
import { fmtTy, fmtTy0 } from "@/lib/format";
import type { CashWindow, ReportFlow } from "@/lib/types";
import { Figure } from "./Figure";
import { StatementTable } from "./StatementTable";
import { FigureHead, Missing, MissingPeriod, PLOT, PeriodColumns, Seg, Story, TWO, color, unitWord, useWidth, type PeriodPick, type ReportData } from "./shared";
import { CASH_SCENE } from "./three/cash";

interface Node extends ReportFlow { y: number; h: number; used: number }

export function CashSankey({ x }: { x: CashWindow }) {
  const [ref, w] = useWidth();
  const H = 390, gap = 46, bw = 12;
  const total = x.inflows.reduce((a, f) => a + f.value, 0) || 1;
  const k = (H - 60 - gap * (Math.max(x.inflows.length, x.outflows.length) - 1)) / total;
  const nodes = (items: ReportFlow[]) => {
    let y = 34 + (H - 60 - (items.length - 1) * gap - total * k) / 2;
    return items.map((f): Node => { const n = { ...f, y, h: f.value * k, used: 0 }; y += n.h + gap; return n; });
  };
  const I = nodes(x.inflows), O = nodes(x.outflows);
  const bands: { d: string; key: string }[] = [];
  let p = 0, q = 0, ri = I[0]?.h ?? 0, ro = O[0]?.h ?? 0;
  while (p < I.length && q < O.length) {
    const h = Math.min(ri, ro), y1 = I[p].y + I[p].used, y2 = O[q].y + O[q].used, m = w / 2;
    bands.push({ d: `M${bw} ${y1}C${m} ${y1} ${m} ${y2} ${w - bw} ${y2}V${y2 + h}C${m} ${y2 + h} ${m} ${y1 + h} ${bw} ${y1 + h}Z`, key: O[q].key });
    I[p].used += h; O[q].used += h; ri -= h; ro -= h;
    if (ri < 1e-6) { p++; ri = I[p]?.h ?? 0; }
    if (ro < 1e-6) { q++; ro = O[q]?.h ?? 0; }
  }
  const node = (n: Node, right: boolean) => {
    const inside = n.h >= 46, tx = right ? w - bw - 12 : bw + 12, y = inside ? n.y + n.h / 2 - 3 : n.y - 25, anchor = right ? "end" : "start";
    return (
      <g key={n.key}>
        <rect x={right ? w - bw : 0} y={n.y} width={bw} height={Math.max(2, n.h)} rx={2} fill={color(n.key)} />
        <text x={tx} y={y} textAnchor={anchor} fill="var(--color-fg-2)">{n.label}</text>
        <text x={tx} y={y + 18} textAnchor={anchor} fontSize={inside ? 18 : 14} fontWeight={600} fill="var(--color-fg)">{fmtTy(n.value)}</text>
      </g>
    );
  };
  const list = (L: ReportFlow[]) => L.map((f) => `${f.label} ${fmtTy(f.value)}`).join(", ");
  return (
    <div ref={ref} style={{ height: H }} className="mt-3.5">
      {w > 0 && (
        <svg role="img" aria-label={`Tiền vào: ${list(x.inflows)}. Tiền ra: ${list(x.outflows)}. Tỷ đồng.`} width={w} height={H} className="block text-[13px] tabular-nums">
          <text x={0} y={11} fontSize={12} fill="var(--color-muted)">Tiền vào</text>
          <text x={w} y={11} fontSize={12} textAnchor="end" fill="var(--color-muted)">Tiền ra</text>
          {bands.map((b, i) => <path key={i} d={b.d} fill={color(b.key)} opacity={0.38} />)}
          {I.map((n) => node(n, false))}{O.map((n) => node(n, true))}
        </svg>
      )}
    </div>
  );
}

function CashVsProfit({ d, at, pick }: { d: ReportData } & PeriodPick) {
  const { rows, profit_title } = d.detail.cash_series;
  const u = unitWord(d);
  const all = rows.flatMap((r) => [r.operating, r.net_profit]).filter((v): v is number => v != null);
  const hi = Math.max(0, ...all) * 1.12 || 1, lo = Math.min(0, ...all) * 1.15;
  const y = (v: number) => 274 - ((v - lo) / (hi - lo)) * 248;
  const cur = rows[at];
  return (
    <section aria-labelledby="fin-cash-series" className="min-w-0">
      <FigureHead id="fin-cash-series" title={profit_title}>
        Cột là tiền thu từ kinh doanh, vạch ngang là lợi nhuận của {u} đó, tỷ đồng. Cột vàng chưa tới vạch: lãi chưa về hết thành tiền.
      </FigureHead>
      {!all.length ? <Missing>Chưa đủ số liệu để so.</Missing> : (
        <PeriodColumns periods={d.periods} at={at} pick={pick} height={330} label={`${cur.label}: tiền từ kinh doanh ${fmtTy(cur.operating)} tỷ, lợi nhuận ${fmtTy(cur.net_profit)} tỷ. ${profit_title}.`}>
          {({ w, slot, x, sel }) => {
            const b = Math.min(54, slot * 0.62);
            return (
              <>
                <line x1={0} x2={w} y1={y(0)} y2={y(0)} stroke="var(--color-line-strong)" />
                {rows.map((r, i) => {
                  const v = r.operating, np = r.net_profit;
                  const h = v == null ? 0 : Math.abs(y(v) - y(0));
                  const short = v != null && np != null && v < np;
                  return (
                    <g key={r.period}>
                      {v != null && <rect x={x(i) - b / 2} y={Math.min(y(v), y(0))} width={b} height={Math.max(1, h)} rx={3} fill={short ? "var(--color-fin-caution)" : "var(--color-fin-revenue)"} opacity={i === sel ? 1 : 0.62} />}
                      {np != null && <line x1={x(i) - b / 2 - 5} x2={x(i) + b / 2 + 5} y1={y(np)} y2={y(np)} stroke="var(--color-fg)" strokeWidth={2.5} />}
                      {v != null && <text x={x(i)} y={v >= 0 ? y(0) + 16 : y(0) - 7} textAnchor="middle" fontSize={12} fontWeight={i === sel ? 600 : 400} fill={i === sel ? "var(--color-fg)" : "var(--color-fg-2)"}>{fmtTy0(v)}</text>}
                    </g>
                  );
                })}
              </>
            );
          }}
        </PeriodColumns>
      )}
    </section>
  );
}

const FLOWS = [["operating", "Kinh doanh"], ["investing", "Đầu tư"], ["financing", "Tài chính"]] as const;

function ThreeFlows({ d, at, pick }: { d: ReportData } & PeriodPick) {
  const { rows, flows_title } = d.detail.cash_series;
  const u = unitWord(d);
  const range = FLOWS.map(([k]) => {
    const v = rows.map((r) => r[k] ?? 0);
    return { hi: Math.max(0, ...v), lo: Math.min(0, ...v) };
  });
  const total = range.reduce((a, r) => a + r.hi - r.lo, 0) || 1;
  const k = (300 - 3 * 44) / total;
  // Mỗi dòng tiền một dải: chừa chỗ cho tên, số trên cột dương và dưới cột âm
  const lanes = FLOWS.reduce<{ key: (typeof FLOWS)[number][0]; name: string; top: number; zero: number; end: number }[]>((out, [key, name], i) => {
    const top = out.length ? out[out.length - 1].end : 0;
    const zero = top + 22 + range[i].hi * k + (range[i].hi ? 14 : 4);
    return [...out, { key, name, top, zero, end: zero - range[i].lo * k + (range[i].lo ? 22 : 8) }];
  }, []);
  const cur = rows[at];
  return (
    <section aria-labelledby="fin-cash-flows" className="min-w-0">
      <FigureHead id="fin-cash-flows" title={flows_title}>Ba dòng tiền từng {u}, chung một thang tỷ đồng. Cột trên vạch là tiền vào, dưới vạch là tiền ra.</FigureHead>
      <PeriodColumns periods={d.periods} at={at} pick={pick} height={344} label={`${cur.label}: ${FLOWS.map(([key, name]) => `${name.toLowerCase()} ${fmtTy(cur[key])} tỷ`).join(", ")}. ${flows_title}.`}>
        {({ w, slot, x, sel }) => {
          const b = Math.min(54, slot * 0.62);
          return lanes.map((l) => (
            <g key={l.key}>
              <text x={2} y={l.top + 14} fill="var(--color-fg-2)">{l.name}</text>
              <line x1={0} x2={w} y1={l.zero} y2={l.zero} stroke="var(--color-line-strong)" />
              {rows.map((r, i) => {
                const v = r[l.key];
                if (v == null) return null;
                const h = Math.abs(v) * k;
                return (
                  <g key={r.period}>
                    <rect x={x(i) - b / 2} y={v > 0 ? l.zero - h : l.zero} width={b} height={Math.max(1, h)} rx={2} fill={color(l.key)} opacity={i === sel ? 1 : 0.62} />
                    <text x={x(i)} y={v > 0 ? l.zero - h - 5 : l.zero + h + 14} textAnchor="middle" fontSize={12} fontWeight={i === sel ? 600 : 400} fill={i === sel ? "var(--color-fg)" : "var(--color-muted)"}>{fmtTy0(v)}</text>
                  </g>
                );
              })}
            </g>
          ));
        }}
      </PeriodColumns>
    </section>
  );
}

export function CashflowTab({ d, at, pick }: { d: ReportData } & PeriodPick) {
  const [span, setSpan] = useState<"year" | "single">("year");
  const p = d.detail.periods[at];
  const x = p.cash;
  const s = x && !x[span] ? (span === "year" ? "single" : "year") : span;
  const win = x?.[s] ?? null;
  const when = s === "year" ? `12 tháng tới ${p.label}` : `${d.mode === "year" ? "Năm" : "Riêng"} ${p.label}`;
  return (
    <>
      {x ? (
        <>
          <Story title={x.title} lead={x.lead} facts={x.facts}>
            <section aria-labelledby="fin-cash-bridge" className={PLOT}>
              {win ? (
                <Figure id="fin-cash-bridge" title="Tiền từ đâu, chảy đi đâu" scene={CASH_SCENE} data={win} captions={win.captions}
                  steps={["tiền đầu kỳ", ...win.flows.map((f) => f.label.toLowerCase()), "tiền cuối kỳ"]}
                  extra={x.year && x.single && <Seg label="Khoảng thời gian" value={s} items={[["year", "12 tháng"], ["single", "Riêng quý"]]} onChange={setSpan} />}
                  note={{ "3d": `${when}, tỷ đồng.`, "2d": `${when}, tỷ đồng. Bề dày dải là số tiền.` }} flat={<CashSankey x={win} />} />
              ) : (
                <>
                  <FigureHead id="fin-cash-bridge" title="Tiền từ đâu, chảy đi đâu" />
                  <Missing>Nguồn chưa có đủ tiền đầu kỳ, cuối kỳ và ba dòng tiền của {p.label}.</Missing>
                </>
              )}
            </section>
          </Story>
          <div className={TWO}><CashVsProfit d={d} at={at} pick={pick} /><ThreeFlows d={d} at={at} pick={pick} /></div>
        </>
      ) : <MissingPeriod label={`${unitWord(d)} ${p.label}`} what="dòng tiền kinh doanh và đầu tư" />}
      <StatementTable id="fin-cash-pattern" title="Báo cáo lưu chuyển tiền tệ" rows={d.tables.cash_flow} d={d} at={at} pick={pick} />
    </>
  );
}
