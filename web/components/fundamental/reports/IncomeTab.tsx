"use client";

// Tab Kết quả kinh doanh: lợi nhuận đổi vì đâu (hình 3D hoặc cầu lợi nhuận phẳng), 100 đồng doanh thu chia cho ai, ba lớp biên lợi
// nhuận và bảng báo cáo, tất cả theo kỳ đang xem.
import { cx } from "@/components/ui/Card";
import { fmtChangeCell, fmtDec1, fmtSignedTy, fmtTy, fmtWeight } from "@/lib/format";
import type { IncomeDetail } from "@/lib/types";
import { Figure } from "./Figure";
import { StatementTable } from "./StatementTable";
import { FigureHead, HALO, Missing, MissingPeriod, PLOT, PeriodColumns, Story, TWO, color, ink, runs, tone, unitWord, useWidth, type PeriodPick, type ReportData } from "./shared";
import { PROFIT_SCENE } from "./three/profit";

interface Bar { key: string; label: string; sub?: string; from: number; to: number; change: number | null }

/** Cột của hình phẳng: cầu từ lợi nhuận cùng kỳ sang kỳ này; chưa có cùng kỳ thì đi từ doanh thu xuống lợi nhuận. */
function bars(x: IncomeDetail, label: string): Bar[] {
  const out: Bar[] = [];
  let run = x.bridge ? x.bridge.base : x.revenue;
  out.push({ key: "base", label: x.bridge ? "Lợi nhuận" : "Doanh thu", sub: x.bridge?.base_label ?? label, from: 0, to: run, change: null });
  const steps = x.bridge ? x.bridge.steps : x.costs.filter((c) => c.key !== "net").map((c) => ({ key: c.key, label: c.short, value: -c.value }));
  for (const s of steps) { out.push({ key: s.key, label: s.label, from: run, to: run + s.value, change: s.value }); run += s.value; }
  out.push({ key: "now", label: "Lợi nhuận", sub: label, from: 0, to: x.net_profit, change: null });
  return out;
}

export function ProfitBridge({ x, label }: { x: IncomeDetail; label: string }) {
  const [ref, w] = useWidth();
  const B = bars(x, label);
  const hi = Math.max(0, ...B.map((b) => Math.max(b.from, b.to))) * 1.02 || 1, lo = Math.min(0, ...B.map((b) => Math.min(b.from, b.to)));
  const fill = (b: Bar) => (b.change == null ? "var(--color-fin-revenue)" : b.change >= 0 ? "var(--color-fin-profit)" : "var(--color-neg)");
  const text = (b: Bar) => (b.change == null ? fmtTy(b.to) : fmtSignedTy(b.change));
  const wide = w > 620;
  const H = wide ? 400 : B.length * 42 + 8;
  const name = `Cầu lợi nhuận, tỷ đồng: ${B.map((b) => `${b.label}${b.sub ? ` ${b.sub}` : ""} ${text(b)}`).join("; ")}.`;
  if (wide) {
    const s = w / B.length, bw = s * 0.74, y = (v: number) => H - 52 - ((v - lo) / (hi - lo)) * (H - 92);
    return (
      <div ref={ref} style={{ height: H }} className="mt-3.5">
        <svg role="img" aria-label={name} width={w} height={H} className="block text-[13px] tabular-nums">
          <line x1={0} x2={w} y1={y(0)} y2={y(0)} stroke="var(--color-line-strong)" />
          {B.map((b, k) => {
            const bx = s * k + (s - bw) / 2, top = Math.max(b.from, b.to), low = Math.min(b.from, b.to);
            return (
              <g key={b.key}>
                <rect x={bx} y={y(top)} width={bw} height={Math.max(2, y(low) - y(top))} rx={3} fill={fill(b)} />
                {k < B.length - 1 && <line x1={bx + bw} x2={s * (k + 1) + (s - bw) / 2} y1={y(b.to)} y2={y(b.to)} stroke="var(--color-muted)" strokeDasharray="2 3" />}
                <text x={bx + bw / 2} y={y(top) - 8} textAnchor="middle" fontWeight={600} fill="var(--color-fg)">{text(b)}</text>
                <text x={bx + bw / 2} y={H - 28} textAnchor="middle" fill={b.sub ? "var(--color-fg)" : "var(--color-fg-2)"} fontWeight={b.sub ? 600 : 400}>{b.label}</text>
                {b.sub && <text x={bx + bw / 2} y={H - 11} textAnchor="middle" fill="var(--color-fg)" fontWeight={600}>{b.sub}</text>}
              </g>
            );
          })}
        </svg>
      </div>
    );
  }
  const L = 96, x0 = (v: number) => L + ((v - lo) / (hi - lo)) * Math.max(0, w - L - 62);
  return (
    <div ref={ref} style={{ height: H }} className="mt-3.5">
      {w > 0 && (
        <svg role="img" aria-label={name} width={w} height={H} className="block text-[13px] tabular-nums">
          {B.map((b, k) => {
            const a = Math.min(b.from, b.to), z = Math.max(b.from, b.to), y = k * 42 + 10;
            return (
              <g key={b.key}>
                <text x={0} y={b.sub ? y + 9 : y + 16} fill={b.sub ? "var(--color-fg)" : "var(--color-fg-2)"} fontWeight={b.sub ? 600 : 400}>{b.label}</text>
                {b.sub && <text x={0} y={y + 25} fontSize={12} fill="var(--color-muted)">{b.sub}</text>}
                <rect x={x0(a)} y={y} width={Math.max(2, x0(z) - x0(a))} height={22} rx={3} fill={fill(b)} />
                <text x={w} y={y + 16} textAnchor="end" fontWeight={600} fill="var(--color-fg)">{text(b)}</text>
              </g>
            );
          })}
        </svg>
      )}
    </div>
  );
}

function Stack({ label, parts }: { label: string; parts: { key: string; label: string; v: number }[] }) {
  return (
    <>
      <p className="m-0 text-[13px] text-fg-2">{label}</p>
      <div aria-hidden="true" className="mt-1.5 mb-1 flex h-11 gap-0.5">
        {parts.filter((p) => p.v > 0).map((p) => (
          <span key={p.key} title={`${p.label} ${fmtDec1(p.v)}`} style={{ flex: `${Math.max(p.v, 0.4)} 0 0`, background: color(p.key), color: ink(p.key) }}
            className="grid min-w-0 place-items-center overflow-hidden rounded-[3px] text-xs font-semibold tabular-nums sm:text-[13px]">{p.v >= 7 ? fmtDec1(p.v) : ""}</span>
        ))}
      </div>
    </>
  );
}

function Hundred({ x, label, base, year }: { x: IncomeDetail; label: string; base: string; year: boolean }) {
  const ago = x.costs.every((c) => c.per100_ago != null);
  return (
    <section aria-labelledby="fin-income-costs" className="min-w-0">
      <FigureHead id="fin-income-costs" title={x.mix_title}>Mỗi thanh là 100 đồng doanh thu, chia theo nơi tiền đi.</FigureHead>
      <div className="mt-4">
        <Stack label={label} parts={x.costs.map((c) => ({ ...c, v: c.per100 }))} />
        {ago && <div className="mt-2"><Stack label={base} parts={x.costs.map((c) => ({ ...c, v: c.per100_ago ?? 0 }))} /></div>}
      </div>
      <table className="mt-3 w-full border-collapse text-sm tabular-nums">
        <thead className="text-[13px] text-muted">
          <tr><th scope="col" className="py-1 text-left font-normal"><span className="sr-only">Khoản</span></th><th scope="col" className="py-1 text-right font-normal">{label}</th>
            {ago && <th scope="col" className="w-26 py-1 text-right font-normal sm:w-30">{year ? "So năm trước" : "So cùng kỳ"}</th>}</tr>
        </thead>
        <tbody>
          {x.costs.map((c) => {
            const flat = c.change == null || Math.abs(c.change) < 0.05;
            return (
              <tr key={c.key} className="border-t border-line">
                <th scope="row" className="py-2 text-left font-normal text-fg"><i aria-hidden="true" className="mr-3 inline-block size-2.5 rounded-[3px]" style={{ background: color(c.key) }} />{c.label}</th>
                <td className="py-2 text-right font-semibold text-fg">{fmtDec1(c.per100)}</td>
                {/* Màu theo ảnh hưởng tới phần giữ lại: chi phí tăng là đỏ, lợi nhuận tăng là xanh */}
                {ago && <td className={cx("py-2 text-right", flat ? "text-muted" : tone(c.key === "net" ? c.change : -(c.change ?? 0)))}>{fmtChangeCell(c.change)}</td>}
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

const MARGINS = [
  { key: "gross", name: "Biên gộp", stroke: "var(--color-fin-revenue)", dy: -13 },
  { key: "operating", name: "Biên hoạt động", stroke: "var(--color-fin-yoy)", dy: -13 },
  { key: "net", name: "Biên ròng", stroke: "var(--color-fin-profit)", dy: 25 },
] as const;

function Margins({ d, at, pick }: { d: ReportData } & PeriodPick) {
  const rows = d.detail.margins;
  const all = rows.flatMap((r) => [r.gross, r.operating, r.net]).filter((v): v is number => v != null);
  const hi = Math.max(1, ...all) * 1.12, lo = Math.min(0, ...all) * 1.12;
  const y = (v: number) => 318 - ((v - lo) / (hi - lo)) * 280;
  const cur = rows[at];
  return (
    <section aria-labelledby="fin-income-margins" className="min-w-0">
      <FigureHead id="fin-income-margins" title={cur?.title ?? "Ba lớp biên lợi nhuận"}>
        Biên gộp trừ giá vốn. Biên hoạt động trừ thêm bán hàng, quản lý, tài chính. Biên ròng trừ thêm thuế và khoản khác.
      </FigureHead>
      {!all.length ? <Missing>Chưa đủ số liệu để tính biên lợi nhuận.</Missing> : (
        <PeriodColumns periods={d.periods} at={at} pick={pick} height={370}
          label={`Biên lợi nhuận ${cur.label}: gộp ${fmtWeight(cur.gross)}, hoạt động ${fmtWeight(cur.operating)}, ròng ${fmtWeight(cur.net)}.`}>
          {({ w, x, sel, narrow }) => (
            <>
              <line x1={0} x2={w} y1={y(0)} y2={y(0)} stroke="var(--color-line-strong)" />
              <text x={2} y={y(0) - 6} fontSize={12} fill="var(--color-muted)">0%</text>
              {MARGINS.map((m) => {
                const v = rows.map((r) => r[m.key]);
                const first = v.findIndex((q) => q != null);
                if (first < 0) return null;
                const now = v[sel];
                // Số của kỳ đang xem ở sát mép thì tên đường nằm bên kia để không đè nhau
                const nameAt = sel === first || sel === first + 1 ? Math.max(first, v.length - 1) : first;
                const nv = v[nameAt];
                return (
                  <g key={m.key}>
                    {runs(v).map((r) => <polyline key={r[0]} points={r.map((i) => `${x(i)},${y(v[i] as number)}`).join(" ")} fill="none" stroke={m.stroke} strokeWidth={2.5} />)}
                    {v.map((q, i) => q != null && <circle key={i} cx={x(i)} cy={y(q)} r={i === sel ? 5 : 3} fill={m.stroke} stroke="var(--color-bg)" strokeWidth={2} />)}
                    {nv != null && nameAt !== sel && <text x={nameAt === first ? 2 : w - 2} y={y(nv) + m.dy - (m.dy < 0 ? 2 : -1)} textAnchor={nameAt === first ? "start" : "end"} fill="var(--color-fg-2)" stroke="var(--color-bg)" {...HALO} fontSize={narrow ? 12 : 13}>{m.name}</text>}
                    {now != null && <text x={Math.min(w - 24, Math.max(24, x(sel)))} y={y(now) + m.dy} textAnchor="middle" fontWeight={600} fill="var(--color-fg)" stroke="var(--color-bg)" {...HALO}>{fmtWeight(now)}</text>}
                  </g>
                );
              })}
            </>
          )}
        </PeriodColumns>
      )}
    </section>
  );
}

export function IncomeTab({ d, at, pick }: { d: ReportData } & PeriodPick) {
  const p = d.detail.periods[at];
  const x = p.income;
  return (
    <>
      {x ? (
        <>
          <Story title={x.title} lead={x.lead} facts={x.facts}>
            <section aria-labelledby="fin-income-waterfall" className={PLOT}>
              <Figure id="fin-income-waterfall" title="Lợi nhuận từ đâu, đổi vì đâu" scene={PROFIT_SCENE} data={x} captions={x.captions}
                steps={["bán được bao nhiêu", "trả giá vốn", "trả chi phí còn lại", "phần giữ lại", `so với ${p.base_label}`]}
                note={{
                  "3d": `Bóc từng khoản chi khỏi doanh thu ${p.label}${x.bridge ? `, rồi so lợi nhuận với ${p.base_label}` : ""}. Tỷ đồng.`,
                  "2d": x.bridge ? `Từ lợi nhuận ${p.base_label} sang ${p.label}, tỷ đồng. Xanh làm lợi nhuận tăng, đỏ làm lợi nhuận giảm.` : `Từ doanh thu xuống lợi nhuận ${p.label}, tỷ đồng.`,
                }}
                flat={<ProfitBridge x={x} label={p.label} />} />
            </section>
          </Story>
          <div className={TWO}>
            <Hundred x={x} label={p.label} base={p.base_label} year={d.mode === "year"} />
            <Margins d={d} at={at} pick={pick} />
          </div>
        </>
      ) : <MissingPeriod label={`${unitWord(d)} ${p.label}`} what="doanh thu, giá vốn hoặc lợi nhuận" />}
      <StatementTable id="fin-income-series" title="Báo cáo kết quả kinh doanh" rows={d.tables.income_statement} d={d} at={at} pick={pick} base="doanh thu" />
    </>
  );
}
