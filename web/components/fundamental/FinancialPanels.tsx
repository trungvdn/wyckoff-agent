"use client";

// Bốn tab báo cáo tài chính của trang Phân tích cơ bản: Kết quả kinh doanh, Cân đối kế toán, Lưu chuyển tiền tệ, Sức khỏe
// tài chính. Mỗi tab: một hình chính (thác lợi nhuận, cán cân, cầu dòng tiền, dấu hiệu cần đọc kỹ), cột theo kỳ, bảng số
// đầy đủ mở khi cần. Mọi con số do API tính (wyckoff/financials.py), giao diện chỉ định dạng.
import { AlertTriangle, ArrowDownToLine, ArrowUpFromLine, CheckCircle2, ChevronDown } from "lucide-react";
import { useState } from "react";
import { MamMascot } from "@/components/common/MamMascot";
import { Card, CardHeader, cx } from "@/components/ui/Card";
import { HelpTip } from "@/components/ui/HelpTip";
import { fmtCompactVnd, fmtDec1, fmtDec2, fmtPct2, fmtRate, fmtTimes, fmtTy, fmtWeight } from "@/lib/format";
import type { FinancialPart, Financials, FinancialSignal, StatementRow } from "@/lib/types";
import { ChangeBars, ComboChart, Donut, LineSeries, StackColumn, Waterfall, waterfallZoomFloor } from "./charts";
import { ChartLesson, LessonChip } from "./LessonDrawer";

type Data = Required<Pick<Financials, "income" | "balance" | "cashflow" | "ratios" | "signals" | "tables" | "periods">>;

const tone = (x: number | null | undefined) => (x == null || x === 0 ? "text-fg" : x > 0 ? "text-pos" : "text-neg");
const money = (v: number) => fmtCompactVnd(v, true);
/** Tỷ đồng có dấu: 1137,4 tỷ -> "+1.137,4"; 0 -> "0,0" (thay đổi so cùng kỳ). */
const signedTy = (vnd: number) => `${vnd > 0 ? "+" : ""}${fmtTy(vnd)}`;

function Kpi({ label, help, children, sub, card = false }: {
  label: string; help: string; children: React.ReactNode; sub?: React.ReactNode;
  /** Thẻ đứng riêng ngoài Card (hàng chỉ số của tab Kết quả kinh doanh): viền và nền như Card */
  card?: boolean;
}) {
  return (
    <div className={cx("flex min-w-0 flex-col", card ? "gap-1 rounded-xl border border-line bg-surface px-3 py-3 min-[400px]:px-4 min-[400px]:py-3.5 sm:px-5 sm:py-4" : "gap-1.5 rounded-lg bg-sunken px-3 py-3")}>
      <dt className="flex items-center gap-1 text-xs font-medium text-muted">{label}<HelpTip term={label}>{help}</HelpTip></dt>
      {/* Màn 320–400px hai thẻ một hàng chỉ còn khoảng 120px: số nhỏ lại để "18.238,27 tỷ" không bị cắt */}
      <dd className={cx("m-0 truncate font-mono font-semibold tabular-nums", card ? "text-base leading-7 tracking-tight min-[360px]:text-lg min-[400px]:text-xl sm:text-2xl sm:leading-8" : "text-base")}>{children}</dd>
      {sub && <span className="text-xs text-muted">{sub}</span>}
    </div>
  );
}

/** Hàng thẻ biểu đồ kiểu bento: màn hẹp một cột, từ lg hai cột đều, từ xl lưới 12 cột để thẻ chính rộng hơn thẻ phụ. */
const BENTO = "grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-12";
/** Độ rộng thẻ trên lưới 12 cột (viết đủ tên lớp để Tailwind sinh CSS). */
const SPAN = { 4: "xl:col-span-4", 5: "xl:col-span-5", 7: "xl:col-span-7", 8: "xl:col-span-8", 12: "lg:col-span-2 xl:col-span-12" } as const;

/** Tên bài từ nhãn server soạn ("Bài 4.2 Lợi nhuận so với dòng tiền" -> "Lợi nhuận so với dòng tiền"). */
const lessonTitle = (label: string) => label.replace(/^Bài [\d.]+\s*/, "");

/** Dòng đầu thẻ biểu đồ: tiêu đề, phần phụ (công tắc) và nhãn bài học mở ngăn bên (#100 giai đoạn 2). */
function ChartHeader({ id, children, extra }: { id: string; children: React.ReactNode; extra?: React.ReactNode }) {
  return (
    <CardHeader className="gap-y-1.5">
      <h2 id={id} className="m-0 min-w-0 text-sm leading-5 font-semibold text-fg">{children}</h2>
      <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1">
        {extra}
        <ChartLesson chart={id} />
      </div>
    </CardHeader>
  );
}

/** Nhận xét nhanh: câu theo mẫu do server soạn và nhãn bài học mở ngăn bên; dòng đầu tiên của tab Kết quả kinh doanh, Cân
 *  đối kế toán, Lưu chuyển tiền tệ. */
function QuickInsight({ label, insight }: { label: string | null; insight: { text: string; lesson: string; lesson_label: string } }) {
  return (
    <aside aria-label="Nhận xét nhanh" className="flex items-start gap-3 rounded-xl border border-line bg-surface px-4 py-3">
      <MamMascot size="xs" className="flex-none" />
      <div className="flex min-w-0 flex-col gap-1 text-sm">
        <span className="text-xs font-semibold text-muted">Nhận xét nhanh · {label}</span>
        <p className="m-0 text-fg">{insight.text}</p>
        <span className="w-fit max-w-full"><LessonChip id={insight.lesson} title={lessonTitle(insight.lesson_label)} full /></span>
      </div>
    </aside>
  );
}

/** Bảng số đầy đủ của một báo cáo (tỷ đồng), đóng sẵn. Cột chỉ tiêu ghim trái khi cuộn ngang, cột kỳ gần nhất tô nền,
 *  số âm màu giảm, dòng tổng in đậm; rê chuột tô cả dòng để dò số theo hàng. */
function StatementTable({ title, rows, periods }: { title: string; rows: StatementRow[]; periods: Data["periods"] }) {
  if (!rows.length) return null;
  const lastIdx = periods.length - 1;
  return (
    <details className="group rounded-xl border border-line bg-surface">
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 rounded-xl px-4 py-2.5 hover:bg-sunken/60 [&::-webkit-details-marker]:hidden">
        <span className="flex min-w-0 flex-col">
          <span className="text-sm font-semibold text-fg">Bảng {title} đầy đủ</span>
          <span className="text-xs text-muted tabular-nums">
            {rows.length} chỉ tiêu · {periods.length} kỳ{periods.length ? ` (${periods[0].label} – ${periods[lastIdx].label})` : ""} · tỷ đồng
          </span>
        </span>
        <ChevronDown aria-hidden="true" className="size-4 flex-none text-muted transition-transform group-open:rotate-180" />
      </summary>
      <div className="max-h-[70vh] overflow-auto border-t border-line">
        <table className="w-full min-w-[640px] border-separate border-spacing-0 text-xs tabular-nums">
          <thead className="sticky top-0 z-10">
            <tr className="text-muted">
              <th scope="col" className="sticky left-0 z-10 w-44 min-w-44 border-b border-line bg-surface px-3 py-2 text-left font-medium sm:w-64 sm:min-w-64">Chỉ tiêu (tỷ đồng)</th>
              {periods.map((p, i) => (
                <th key={p.period} scope="col" className={cx("border-b border-line px-2 py-2 text-right font-medium whitespace-nowrap",
                  i === lastIdx ? "bg-raised text-fg" : "bg-surface")}>{p.label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const total = r.level <= 1;
              return (
                <tr key={r.id} className="group/row">
                  <th scope="row" className={cx("sticky left-0 border-b border-line/60 bg-surface px-3 py-1.5 text-left leading-snug shadow-[1px_0_0_var(--color-line)] group-hover/row:bg-sunken",
                    total ? "font-semibold text-fg" : "pl-6 font-normal text-fg-2")}>{r.name}</th>
                  {r.values.map((v, i) => (
                    <td key={periods[i]?.period ?? i} className={cx("border-b border-line/60 px-2 py-1.5 text-right font-mono whitespace-nowrap group-hover/row:bg-sunken",
                      i === lastIdx && "bg-raised/60", total && "font-semibold", v != null && v < 0 ? "text-neg" : total ? "text-fg" : "text-fg-2")}>
                      {fmtTy(v)}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </details>
  );
}

// ------------------------------------------------------------------ Kết quả kinh doanh

const COST_COLORS: Record<string, string> = {
  selling: "var(--color-fin-cost-1)", admin: "var(--color-fin-cost-2)",
  financial: "var(--color-fin-cost-3)", tax: "var(--color-fin-cost-4)",
};

/** Kỳ cùng kỳ năm trước của một kỳ ("2026-Q3" -> "2025-Q3", "2025" -> "2024"), để tra số có sẵn trong chuỗi kỳ. */
const yearAgoPeriod = (p: string) => `${Number(p.slice(0, 4)) - 1}${p.slice(4)}`;

export function IncomePanel({ d }: { d: Data }) {
  const inc = d.income;
  // Chỉ số kỳ này so cùng kỳ: lấy từ `kpis`; thiếu ô nào (API cũ, kpis rỗng) thì dùng đúng số đó trong chuỗi kỳ API trả
  const last = inc.series[inc.series.length - 1];
  const ago = last ? inc.series.find((p) => p.period === yearAgoPeriod(last.period)) : undefined;
  const kp = inc.kpis ?? ({} as Partial<Data["income"]["kpis"]>);
  const k = {
    revenue: kp.revenue ?? last?.revenue ?? null, revenue_year_ago: kp.revenue_year_ago ?? ago?.revenue ?? null,
    revenue_yoy: kp.revenue_yoy ?? last?.revenue_yoy ?? null,
    net_profit: kp.net_profit ?? last?.net_profit ?? null, net_profit_year_ago: kp.net_profit_year_ago ?? ago?.net_profit ?? null,
    profit_yoy: kp.profit_yoy ?? last?.profit_yoy ?? null,
    gross_margin: kp.gross_margin ?? last?.gross_margin ?? null, gross_margin_year_ago: kp.gross_margin_year_ago ?? ago?.gross_margin ?? null,
    net_margin: kp.net_margin ?? last?.net_margin ?? null, net_margin_year_ago: kp.net_margin_year_ago ?? ago?.net_margin ?? null,
  };
  const costs = inc.costs;
  return (
    <div className="flex flex-col gap-4">
      {/* Nhận xét nhanh trên cùng, rồi chỉ số kỳ này so cùng kỳ */}
      {inc.insight && <QuickInsight label={inc.label} insight={inc.insight} />}
      <dl aria-label={`Chỉ số kết quả kinh doanh ${inc.label ?? ""}`} className="m-0 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Kpi card label="Doanh thu so cùng kỳ" help="Doanh thu thuần kỳ này so với cùng kỳ năm trước."
          sub={`Kỳ này ${fmtTy(k.revenue)} tỷ · cùng kỳ ${fmtTy(k.revenue_year_ago)} tỷ`}>
          <span className={tone(k.revenue_yoy)}>{fmtPct2(k.revenue_yoy)}</span>
        </Kpi>
        <Kpi card label="Lợi nhuận so cùng kỳ" help="Lợi nhuận sau thuế kỳ này so với cùng kỳ năm trước. Cùng kỳ lỗ thì không tính."
          sub={`Kỳ này ${fmtTy(k.net_profit)} tỷ · cùng kỳ ${fmtTy(k.net_profit_year_ago)} tỷ`}>
          <span className={tone(k.profit_yoy)}>{fmtPct2(k.profit_yoy)}</span>
        </Kpi>
        <Kpi card label="Biên lợi nhuận gộp" help="Lợi nhuận gộp chia doanh thu thuần: còn lại bao nhiêu sau giá vốn." sub={`Cùng kỳ ${fmtWeight(k.gross_margin_year_ago)}`}>
          {fmtWeight(k.gross_margin)}
        </Kpi>
        <Kpi card label="Biên lợi nhuận ròng" help="Lợi nhuận sau thuế chia doanh thu thuần." sub={`Cùng kỳ ${fmtWeight(k.net_margin_year_ago)}`}>
          {fmtWeight(k.net_margin)}
        </Kpi>
      </dl>
      {/* Hàng 1, kỳ hiện tại: thác lợi nhuận và cơ cấu chi phí phóng to phần sau lợi nhuận gộp của thác.
          Hàng 2, qua các kỳ: doanh thu, lợi nhuận và biên lợi nhuận cùng trục kỳ. Màn hẹp xếp một cột theo thứ tự này. */}
      <div className={BENTO}>
        <Card labelledBy="fin-income-waterfall" className={SPAN[8]}>
          <ChartHeader id="fin-income-waterfall">Từ 100 đồng doanh thu còn lại bao nhiêu lợi nhuận · {inc.label ?? "—"}</ChartHeader>
          {inc.waterfall.length ? (
            <Waterfall
              steps={inc.waterfall}
              height={180}
              label={`Thác lợi nhuận ${inc.label}: ${inc.waterfall.map((s) => `${s.label} ${fmtDec1(s.per100)}`).join(", ")}`}
              value={(s) => `${(s.per100 ?? 0) > 0 && s.kind === "step" ? "+" : ""}${fmtDec1(s.per100)}`}
              totalColor={(s) => (s.key === "revenue" ? "var(--color-fin-revenue)" : "var(--color-fin-profit)")}
              tooltip={(s) => (
                <>
                  <span className="font-semibold text-fg">{s.label}</span>
                  <span><b className="font-mono text-fg tabular-nums">{fmtTy(s.value)} tỷ đồng</b></span>
                  <span>{fmtDec1(s.per100)} đồng trên 100 đồng doanh thu</span>
                </>
              )}
            />
          ) : <p className="m-0 text-sm text-muted">Kỳ này thiếu doanh thu hoặc lợi nhuận nên chưa vẽ được.</p>}
          <p className="m-0 text-xs text-muted">
            Số trên cột là phần của 100 đồng doanh thu thuần. Cột xanh lá cộng thêm, cột đỏ trừ đi. Rê chuột hoặc chạm vào cột để xem số tỷ đồng.
          </p>
        </Card>
        <Card labelledBy="fin-income-costs" className={SPAN[4]}>
          <ChartHeader id="fin-income-costs">Cơ cấu chi phí vận hành và thuế · {costs?.label ?? inc.label ?? "—"}</ChartHeader>
          {costs ? (
            <Donut
              slices={costs.parts.map((p) => ({ key: p.key, label: p.label, value: p.value, color: COST_COLORS[p.key] }))}
              label={`Chi phí sau lợi nhuận gộp ${costs.label}: ${costs.parts.map((p) => `${p.label} ${fmtWeight(p.pct_revenue)} doanh thu`).join(", ")}`}
              center={(
                <>
                  <span className="font-mono text-lg font-semibold text-fg tabular-nums">{fmtWeight(costs.total_pct_revenue)}</span>
                  <span className="text-[11px] text-muted">doanh thu</span>
                </>
              )}
              legend={(s) => {
                const part = costs.parts.find((p) => p.key === s.key);
                return (
                  <>
                    <span title={s.label} className="block truncate text-fg-2">{s.label}</span>
                    <span className="font-mono text-muted tabular-nums">
                      <b className="font-semibold text-fg">{fmtWeight(part?.pct_revenue)}</b> doanh thu · {fmtTy(s.value)} tỷ
                    </span>
                  </>
                );
              }}
            />
          ) : <p className="m-0 text-sm text-muted">Kỳ này thiếu doanh thu hoặc các khoản chi phí nên chưa vẽ được.</p>}
          <p className="m-0 text-xs text-muted">
            Phóng to các khoản nằm sau lợi nhuận gộp trên thác lợi nhuận. Số giữa vòng là tổng các khoản này trên doanh thu thuần; chi phí
            tài chính chỉ tính phần chi, chưa trừ doanh thu tài chính.
          </p>
        </Card>
        <Card labelledBy="fin-income-series" className={SPAN[8]}>
          <ChartHeader id="fin-income-series">Doanh thu và lợi nhuận qua các kỳ</ChartHeader>
          <ComboChart
            toggleable
            points={inc.series}
            label="Doanh thu thuần (cột, trục trái) và lợi nhuận sau thuế (đường, trục phải) theo kỳ"
            bar={{ key: "revenue", label: "Doanh thu thuần", color: "var(--color-fin-revenue)", get: (p) => p.revenue }}
            line={{ key: "net", label: "Lợi nhuận sau thuế", color: "var(--color-fin-profit)", get: (p) => p.net_profit }}
              tooltip={(p) => (
              <>
                <span className="font-semibold text-fg">{p.label}</span>
                <span>Doanh thu thuần: <b className="font-mono text-fg tabular-nums">{fmtTy(p.revenue)} tỷ</b></span>
                <span>Lợi nhuận sau thuế: <b className="font-mono text-fg tabular-nums">{fmtTy(p.net_profit)} tỷ</b></span>
                <span>Biên gộp: <b className="font-mono text-fg tabular-nums">{fmtWeight(p.gross_margin)}</b></span>
              </>
            )}
          />
          <p className="m-0 text-xs text-muted">
            Hai trục có thang riêng nên chỉ so hướng đi của cột và đường (cùng tăng, cùng giảm hay ngược chiều), không so độ cao giữa
            chúng. Biên lợi nhuận từng kỳ ở biểu đồ bên cạnh.
          </p>
        </Card>
        <Card labelledBy="fin-income-margins" className={SPAN[4]}>
          <ChartHeader id="fin-income-margins">Diễn biến biên lợi nhuận qua các kỳ</ChartHeader>
          <LineSeries
            toggleable
            points={inc.series}
            label="Biên lợi nhuận gộp và biên lợi nhuận ròng theo kỳ (%)"
            fmt={fmtWeight}
            series={[
              { key: "gross", label: "Biên lợi nhuận gộp (%)", color: "var(--color-fin-gross-margin)", get: (p) => p.gross_margin },
              { key: "net", label: "Biên lợi nhuận ròng (%)", color: "var(--color-fin-net-margin)", get: (p) => p.net_margin },
            ]}
          />
          <p className="m-0 text-xs text-muted">
            Khoảng cách giữa hai đường là phần chi phí bán hàng, quản lý, tài chính và thuế ăn vào lợi nhuận gộp. Rê chuột hoặc chạm vào
            một kỳ để xem số.
          </p>
        </Card>
      </div>
      <StatementTable title="kết quả kinh doanh" rows={d.tables.income_statement} periods={d.periods} />
    </div>
  );
}

// ------------------------------------------------------------------ Cân đối kế toán

const BALANCE_COLORS: Record<string, string> = {
  cash: "var(--color-fin-asset-1)", investments: "var(--color-fin-asset-1)", receivables: "var(--color-fin-asset-2)",
  inventory: "var(--color-fin-asset-2)", other_short: "var(--color-fin-asset-3)", fixed: "var(--color-fin-asset-4)",
  other_long: "var(--color-fin-asset-4)", other: "var(--color-fin-asset-3)",
  short_liab: "var(--color-fin-liab-short)", long_liab: "var(--color-fin-liab-long)", equity: "var(--color-fin-equity)",
};

const LEVEL_TONE: Record<string, string> = {
  low: "text-pos", mid: "text-fin-caution", high: "text-neg", covered: "text-pos", short: "text-neg",
};

/** Dòng phụ của thẻ chỉ số: % so cùng kỳ (xanh tăng, đỏ giảm) hoặc nhãn mô tả mức do API trả. */
function Yoy({ x }: { x: number | null | undefined }) {
  return x == null ? <>Chưa có số cùng kỳ</> : <><span className={cx("font-mono font-semibold tabular-nums", tone(x))}>{fmtPct2(x)}</span> so với cùng kỳ</>;
}

function Level({ v }: { v: { level: string; text: string } | null | undefined }) {
  return v ? <span className={cx("font-semibold", LEVEL_TONE[v.level])}>{v.text}</span> : <>—</>;
}

export function BalancePanel({ d }: { d: Data }) {
  const bal = d.balance;
  const history = bal.history;
  const [pick, setPick] = useState<string | null>(null);
  const shown = history.find((h) => h.period === pick) ?? history[history.length - 1];
  const idx = shown ? history.indexOf(shown) : -1;
  const last = bal.series[bal.series.length - 1];
  const k = bal.kpis;
  const ch = bal.changes;
  return (
    <div className="flex flex-col gap-4">
      {bal.insight && <QuickInsight label={bal.label} insight={bal.insight} />}
      <dl aria-label={`Chỉ số cân đối kế toán ${bal.label ?? ""}`} className="m-0 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Kpi card label="Tổng tài sản" help="Tổng cộng tài sản cuối kỳ, so với cuối kỳ cùng kỳ năm trước." sub={<Yoy x={k?.total_assets_yoy} />}>
          {fmtCompactVnd(k?.total_assets ?? last?.total_assets, true)}
        </Kpi>
        <Kpi card label="Nợ phải trả / vốn chủ" help="Nợ phải trả chia vốn chủ sở hữu: mỗi đồng vốn của chủ đi kèm bao nhiêu đồng nợ (gồm cả nợ không lãi như phải trả người bán). Nhãn theo mốc tham khảo chung dưới 1, 1–2, trên 2 lần; mốc hợp lý khác nhau theo ngành."
          sub={<Level v={k?.leverage} />}>
          {fmtTimes(k?.liabilities_to_equity ?? last?.liabilities_to_equity)}
        </Kpi>
        <Kpi card label="Thanh toán hiện hành" help="Tài sản ngắn hạn chia nợ ngắn hạn. Từ 1 trở lên là tài sản ngắn hạn đủ phủ nợ tới hạn trong năm; mốc hợp lý khác nhau theo ngành."
          sub={<Level v={k?.liquidity} />}>
          {fmtTimes(k?.current_ratio ?? last?.current_ratio)}
        </Kpi>
        <Kpi card label="Vốn chủ sở hữu" help="Vốn chủ sở hữu cuối kỳ (gồm cả lợi ích cổ đông không kiểm soát), so với cùng kỳ năm trước." sub={<Yoy x={k?.equity_yoy} />}>
          {fmtCompactVnd(k?.equity ?? last?.equity, true)}
        </Kpi>
      </dl>
      {/* Hàng 1, một kỳ: cơ cấu (kéo xem kỳ khác) và tăng giảm so cùng kỳ. Hàng 2, qua các kỳ: đòn bẩy và thanh khoản ngắn
          hạn, cùng trục kỳ. Màn hẹp xếp một cột theo thứ tự này. */}
      <div className={BENTO}>
        <Card labelledBy="fin-balance" className={SPAN[7]}>
          <ChartHeader id="fin-balance">Cán cân: công ty có gì và lấy tiền từ đâu · {shown?.label ?? "—"}</ChartHeader>
          {shown ? (
            <>
              {/* Đối xứng gương từ sm: Tài sản (chú giải trái, cột phải) | Nguồn vốn (cột trái, chú giải phải), hai cột sát trục giữa */}
              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 sm:gap-4">
                <StackColumn mirror title="Tài sản" parts={shown.assets as FinancialPart[]} colors={BALANCE_COLORS} money={money} />
                <StackColumn title="Nguồn vốn" parts={shown.sources as FinancialPart[]} colors={BALANCE_COLORS} money={money} />
              </div>
              {history.length > 1 && (
                <label className="flex flex-col gap-1.5 text-xs text-muted">
                  <span>Kéo để xem cơ cấu qua các kỳ: <span className="font-semibold text-fg">{shown.label}</span></span>
                  <input type="range" min={0} max={history.length - 1} step={1} value={idx}
                    onChange={(e) => setPick(history[Number(e.target.value)]?.period ?? null)}
                    className="w-full accent-pos" aria-valuetext={shown.label} />
                </label>
              )}
              <p className="m-0 text-xs text-muted">
                Hai cột luôn cao bằng nhau: mọi tài sản đều được tài trợ bằng nợ hoặc vốn của chủ. Tài sản xếp từ ngắn hạn (trên) tới dài
                hạn (dưới); số trong cột là phần trăm tổng tài sản.
              </p>
            </>
          ) : <p className="m-0 text-sm text-muted">Chưa có bảng cân đối kế toán.</p>}
        </Card>
        <Card labelledBy="fin-balance-changes" className={SPAN[5]}>
          <ChartHeader id="fin-balance-changes">Tăng giảm so với cùng kỳ · {ch ? `${ch.label} so với ${ch.base_label}` : "—"}</ChartHeader>
          {ch ? (
            <>
              <ChangeBars
                groups={[{ title: "Tài sản", rows: ch.assets }, { title: "Nguồn vốn", rows: ch.sources }]}
                colors={BALANCE_COLORS}
                label={`Thay đổi từng khoản ${ch.label} so với ${ch.base_label}: ${[...ch.assets, ...ch.sources].map((r) => `${r.label} ${signedTy(r.change)}`).join(", ")}`}
                money={signedTy}
                tip={(r) => (
                  <>
                    <span className="font-semibold text-fg">{r.label}</span>
                    <span>{ch.label}: <b className="font-mono text-fg tabular-nums">{fmtTy(r.value)} tỷ</b></span>
                    <span>{ch.base_label}: <b className="font-mono text-fg tabular-nums">{fmtTy(r.base)} tỷ</b></span>
                  </>
                )}
              />
              <p className="m-0 text-xs text-muted">
                Tỷ đồng. Tổng tài sản {ch.total_change >= 0 ? "tăng" : "giảm"} <b className="font-mono text-fg tabular-nums">{fmtTy(Math.abs(ch.total_change))} tỷ</b>; phần tài sản tăng thêm được tài trợ bằng nợ hoặc vốn chủ ở nhóm Nguồn vốn. Rê chuột hoặc chạm vào một dòng để xem số hai kỳ.
              </p>
            </>
          ) : <p className="m-0 text-sm text-muted">Chưa có số cùng kỳ năm trước để so.</p>}
        </Card>
      </div>
      <div className={BENTO}>
        <Card labelledBy="fin-balance-series" className={SPAN[7]}>
          <ChartHeader id="fin-balance-series">Nợ và vốn chủ qua các kỳ</ChartHeader>
          <ComboChart
            toggleable
            points={bal.series}
            label="Nợ phải trả và vốn chủ sở hữu theo kỳ (cột, trục trái) và nợ phải trả trên vốn chủ (đường nét đứt, trục phải)"
            bar={[
              { key: "liab", label: "Nợ phải trả", color: "var(--color-fin-liab-short)", get: (p) => p.liabilities },
              { key: "equity", label: "Vốn chủ sở hữu", color: "var(--color-fin-equity)", get: (p) => p.equity },
            ]}
            line={{ key: "lev", label: "Nợ / vốn chủ", color: "var(--color-fin-leverage)", get: (p) => p.liabilities_to_equity }}
            dashed lineUnit="lần" lineTick={fmtDec2}
            tooltip={(p) => (
              <>
                <span className="font-semibold text-fg">{p.label}</span>
                <span>Nợ phải trả: <b className="font-mono text-fg tabular-nums">{fmtTy(p.liabilities)} tỷ</b></span>
                <span>Vốn chủ sở hữu: <b className="font-mono text-fg tabular-nums">{fmtTy(p.equity)} tỷ</b></span>
                <span>Nợ / vốn chủ: <b className="font-mono text-fg tabular-nums">{fmtTimes(p.liabilities_to_equity)}</b></span>
              </>
            )}
          />
          <p className="m-0 text-xs text-muted">
            Cột đọc theo tỷ đồng ở trục trái, đường nét đứt đọc theo số lần ở trục phải. Đường đi lên là mỗi đồng vốn chủ gánh nhiều
            nợ hơn.
          </p>
        </Card>
        <Card labelledBy="fin-balance-short" className={SPAN[5]}>
          <ChartHeader id="fin-balance-short">Khả năng trả nợ ngắn hạn qua các kỳ</ChartHeader>
          <ComboChart
            toggleable
            points={bal.series}
            label="Tài sản ngắn hạn và nợ ngắn hạn theo kỳ (cột, trục trái) và thanh toán hiện hành (đường nét đứt, trục phải)"
            bar={[
              { key: "sa", label: "Tài sản ngắn hạn", color: "var(--color-fin-asset-2)", get: (p) => p.short_assets ?? null },
              { key: "sl", label: "Nợ ngắn hạn", color: "var(--color-fin-liab-short)", get: (p) => p.short_liabilities ?? null },
            ]}
            line={{ key: "cr", label: "Thanh toán hiện hành", color: "var(--color-fin-liquidity)", get: (p) => p.current_ratio }}
            dashed lineUnit="lần" lineTick={fmtDec2}
            tooltip={(p) => (
              <>
                <span className="font-semibold text-fg">{p.label}</span>
                <span>Tài sản ngắn hạn: <b className="font-mono text-fg tabular-nums">{fmtTy(p.short_assets)} tỷ</b></span>
                <span>Nợ ngắn hạn: <b className="font-mono text-fg tabular-nums">{fmtTy(p.short_liabilities)} tỷ</b></span>
                <span>Thanh toán hiện hành: <b className="font-mono text-fg tabular-nums">{fmtTimes(p.current_ratio)}</b></span>
              </>
            )}
          />
          <p className="m-0 text-xs text-muted">
            Cột xanh cao hơn cột cam (đường trên 1 lần) là tài sản ngắn hạn đủ phủ nợ tới hạn trong năm. Rê chuột hoặc chạm vào một kỳ để
            xem số.
          </p>
        </Card>
      </div>
      <StatementTable title="cân đối kế toán" rows={d.tables.balance_sheet} periods={d.periods} />
    </div>
  );
}

// ------------------------------------------------------------------ Lưu chuyển tiền tệ

const CASH_COLORS = {
  operating: "var(--color-fin-cf-operating)", investing: "var(--color-fin-flow-investing)", financing: "var(--color-fin-cf-financing)",
} as const;

const CONVERSION_TONE: Record<string, string> = { cash: "text-pos", partial: "text-fin-caution", low: "text-neg" };

/** Tỷ đồng có dấu cho số trên cột thác dòng tiền: +1.204,0 / -778,8. */
const signedTyShort = (vnd: number) => `${vnd > 0 ? "+" : ""}${fmtTy(vnd)}`;

/** Ba ô dòng tiền 12 tháng (vào / ra) và câu mô tả mẫu hình. */
function CashPattern({ p }: { p: NonNullable<Data["cashflow"]["pattern"]> }) {
  return (
    <div className="flex flex-1 flex-col justify-center gap-4">
      <ul className="m-0 grid list-none grid-cols-3 gap-2 p-0">
        {p.flows.map((f) => {
          const inflow = f.value >= 0;
          const Icon = inflow ? ArrowDownToLine : ArrowUpFromLine;
          return (
            <li key={f.key} className="flex min-w-0 flex-col items-center gap-1.5 rounded-lg border border-line bg-sunken px-2 py-3 text-center">
              <span aria-hidden="true" className="h-1 w-8 rounded-full" style={{ background: CASH_COLORS[f.key] }} />
              <span className="text-xs font-medium text-fg-2">{f.label}</span>
              <span className={cx("inline-flex items-center gap-1 text-xs font-semibold", inflow ? "text-pos" : "text-fg-2")}>
                <Icon aria-hidden="true" className="size-3.5" />{inflow ? "Tiền vào" : "Tiền ra"}
              </span>
              <span className={cx("font-mono text-sm font-semibold tabular-nums", tone(f.value))}>{signedTyShort(f.value)} tỷ</span>
            </li>
          );
        })}
      </ul>
      <div className="flex flex-col gap-1 rounded-lg border border-line px-3 py-2.5">
        <span className="font-mono text-xs text-muted tabular-nums" aria-label={`Mẫu hình ${p.code}`}>
          Mẫu hình {p.code.split("").map((c) => (c === "+" ? "+" : "−")).join(" ")}
        </span>
        <span className="text-sm font-semibold text-fg">{p.title}</span>
        <span className="text-xs text-fg-2">{p.text}</span>
      </div>
    </div>
  );
}

export function CashflowPanel({ d }: { d: Data }) {
  const cf = d.cashflow;
  const k = cf.kpis;
  const ratio = k?.cfo_to_profit ?? cf.cfo_to_profit;
  const [zoom, setZoom] = useState(false);
  const zoomFloor = waterfallZoomFloor(cf.bridge);   // null: có cột âm, không thu phóng được
  const floor = zoom ? zoomFloor : null;
  return (
    <div className="flex flex-col gap-4">
      {cf.insight && <QuickInsight label={cf.label} insight={cf.insight} />}
      <dl aria-label={`Chỉ số lưu chuyển tiền tệ ${cf.label ?? ""}`} className="m-0 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Kpi card label="Tiền từ kinh doanh 12 tháng" help="Lưu chuyển tiền thuần từ hoạt động kinh doanh cộng 4 quý gần nhất (hoặc cả năm), so với 12 tháng tới cùng kỳ năm trước."
          sub={<Yoy x={k?.cfo_ttm_yoy} />}>
          <span className={tone(k?.cfo_ttm ?? cf.cfo_ttm)}>{fmtCompactVnd(k?.cfo_ttm ?? cf.cfo_ttm, true)}</span>
        </Kpi>
        <Kpi card label="Lợi nhuận sau thuế 12 tháng" help="Lợi nhuận sau thuế cộng 4 quý gần nhất (hoặc cả năm): con số để so với tiền thật thu về."
          sub="Lợi nhuận trên sổ sách">
          <span className={tone(k?.net_profit_ttm ?? cf.net_profit_ttm)}>{fmtCompactVnd(k?.net_profit_ttm ?? cf.net_profit_ttm, true)}</span>
        </Kpi>
        <Kpi card label="Tiền kinh doanh / lợi nhuận" help="Dòng tiền kinh doanh 12 tháng chia lợi nhuận sau thuế 12 tháng: từ 1 lần là lợi nhuận đã về thành tiền; dưới 0,5 lần là dấu hiệu cần đọc kỹ ở tab Sức khỏe. Lợi nhuận âm thì không tính."
          sub={k?.conversion ? <span className={cx("font-semibold", CONVERSION_TONE[k.conversion.level])}>{k.conversion.text}</span> : "—"}>
          {fmtTimes(ratio)}
        </Kpi>
        <Kpi card label="Còn lại sau đầu tư 12 tháng" help="Tiền từ kinh doanh cộng tiền từ đầu tư 12 tháng: gần đúng dòng tiền tự do (bài 4.3), tính cả khoản đầu tư tài chính chứ không chỉ chi mua tài sản cố định."
          sub="Kinh doanh + đầu tư (gần đúng dòng tiền tự do)">
          <span className={tone(k?.after_investing_ttm)}>{fmtCompactVnd(k?.after_investing_ttm, true)}</span>
        </Kpi>
      </dl>
      {/* Hàng 1, kỳ gần nhất: tiền đầu kỳ thành cuối kỳ, và chiều ba dòng tiền 12 tháng. Hàng 2, qua các kỳ: lợi nhuận so với
          tiền thật, và ba dòng tiền. Màn hẹp xếp một cột theo thứ tự này. */}
      <div className={BENTO}>
        <Card labelledBy="fin-cash-bridge" className={SPAN[8]}>
          <ChartHeader id="fin-cash-bridge" extra={zoomFloor != null && (
                <button type="button" role="switch" aria-checked={zoom} onClick={() => setZoom((z) => !z)}
                  className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded text-xs text-fg-2 hover:text-fg">
                  <span aria-hidden="true" className={cx("relative h-4 w-7 flex-none rounded-full transition-colors", zoom ? "bg-pos" : "bg-line-strong")}>
                    <span className={cx("absolute top-0.5 size-3 rounded-full bg-white transition-[left]", zoom ? "left-[14px]" : "left-0.5")} />
                  </span>
                  Thu phóng biến động
                </button>
              )}>
            Tiền đi đâu trong kỳ · {cf.label ?? "—"}
          </ChartHeader>
          {cf.bridge.length ? (
            <Waterfall
              steps={cf.bridge}
              height={180}
              label={`Cầu dòng tiền ${cf.label}: ${cf.bridge.map((s) => `${s.label} ${fmtCompactVnd(s.value, true)}`).join(", ")}`}
              value={(s) => (s.kind === "step" ? signedTyShort(s.value) : fmtTy(s.value))}
              totalColor={() => "var(--color-fin-asset-2)"}
              valueTone
              floor={floor}
              tooltip={(s) => (
                <>
                  <span className="font-semibold text-fg">{s.label}</span>
                  <span><b className="font-mono text-fg tabular-nums">{fmtTy(s.value)} tỷ đồng</b></span>
                </>
              )}
            />
          ) : <p className="m-0 text-sm text-muted">Kỳ này thiếu số dòng tiền nên chưa vẽ được.</p>}
          <p className="m-0 text-xs text-muted">
            Tỷ đồng, riêng quý {cf.label}. Tiền đầu kỳ cộng tiền thu chi từ kinh doanh, đầu tư, tài chính thành tiền cuối kỳ. Cột xanh lá
            là tiền vào, cột đỏ là tiền ra.
            {floor != null && (
              <> <b className="font-semibold text-fg-2">Trục bắt đầu từ {fmtTy(floor)} tỷ, không từ 0: hai cột đầu kỳ, cuối kỳ bị cắt chân.</b></>
            )}
          </p>
        </Card>
        <Card labelledBy="fin-cash-pattern" className={SPAN[4]}>
          <ChartHeader id="fin-cash-pattern">Ba dòng tiền 12 tháng đi chiều nào</ChartHeader>
          {cf.pattern ? <CashPattern p={cf.pattern} /> : <p className="m-0 text-sm text-muted">Chưa đủ 12 tháng số dòng tiền để xếp mẫu hình.</p>}
          <p className="m-0 text-xs text-muted">
            Mẫu hình chỉ mô tả tiền vào, tiền ra ở mỗi hoạt động. Dòng đầu tư âm thường là đang mua sắm, mở rộng; cần đọc cùng lợi nhuận
            và nợ để hiểu đủ.
          </p>
        </Card>
        <Card labelledBy="fin-cash-series" className={SPAN[5]}>
          <ChartHeader id="fin-cash-series">Lợi nhuận so với tiền thật thu về</ChartHeader>
          <ComboChart
            toggleable
            points={cf.series}
            label="Lợi nhuận sau thuế và tiền từ kinh doanh theo kỳ (cột, trục trái) và tiền kinh doanh trên lợi nhuận 12 tháng (đường nét đứt, trục phải)"
            bar={[
              { key: "profit", label: "Lợi nhuận sau thuế", color: "var(--color-fin-profit)", get: (p) => p.net_profit },
              { key: "cfo", label: "Tiền từ kinh doanh", color: "var(--color-fin-cf-operating)", get: (p) => p.operating },
            ]}
            line={{ key: "ratio", label: "Tiền / lợi nhuận 12 tháng", color: "var(--color-fin-cash-ratio)", get: (p) => p.cfo_to_profit_ttm ?? null }}
            dashed lineUnit="lần" lineTick={fmtDec2}
            tooltip={(p) => (
              <>
                <span className="font-semibold text-fg">{p.label}</span>
                <span>Lợi nhuận sau thuế: <b className="font-mono text-fg tabular-nums">{fmtTy(p.net_profit)} tỷ</b></span>
                <span>Tiền từ kinh doanh: <b className="font-mono text-fg tabular-nums">{fmtTy(p.operating)} tỷ</b></span>
                <span>Tiền / lợi nhuận 12 tháng: <b className="font-mono text-fg tabular-nums">{fmtTimes(p.cfo_to_profit_ttm)}</b></span>
              </>
            )}
          />
          <p className="m-0 text-xs text-muted">
            Cột theo quý; đường nét đứt tính trên 12 tháng nên ít dao động hơn. Đường ở trên 1 lần là lợi nhuận đã về thành tiền.
          </p>
        </Card>
        <Card labelledBy="fin-cash-flows" className={SPAN[7]}>
          <ChartHeader id="fin-cash-flows">Ba dòng tiền qua các kỳ</ChartHeader>
          <ComboChart
            toggleable
            points={cf.series}
            negColor={false}
            label="Dòng tiền kinh doanh, đầu tư, tài chính theo kỳ (tỷ đồng)"
            bar={[
              { key: "operating", label: "Kinh doanh", color: CASH_COLORS.operating, get: (p) => p.operating },
              { key: "investing", label: "Đầu tư", color: CASH_COLORS.investing, get: (p) => p.investing },
              { key: "financing", label: "Tài chính", color: CASH_COLORS.financing, get: (p) => p.financing },
            ]}
            line={{ key: "fcf", label: "Dòng tiền tự do ước tính (kinh doanh + đầu tư)", color: "var(--color-fin-fcf)", get: (p) => p.after_investing }}
            lineAxis="left"
            tooltip={(p) => (
              <>
                <span className="font-semibold text-fg">{p.label}</span>
                <span>Kinh doanh: <b className="font-mono text-fg tabular-nums">{fmtTy(p.operating)} tỷ</b></span>
                <span>Đầu tư: <b className="font-mono text-fg tabular-nums">{fmtTy(p.investing)} tỷ</b></span>
                <span>Tài chính: <b className="font-mono text-fg tabular-nums">{fmtTy(p.financing)} tỷ</b></span>
                <span>Dòng tiền tự do ước tính: <b className="font-mono text-fg tabular-nums">{fmtTy(p.after_investing)} tỷ</b></span>
              </>
            )}
          />
          <p className="m-0 text-xs text-muted">
            Cột dưới đường 0 là tiền ra. Đường vàng là kinh doanh cộng đầu tư, cùng trục với cột: điểm trên đường 0 là còn tiền dư sau
            đầu tư. Gần đúng dòng tiền tự do vì tính cả khoản đầu tư tài chính, không chỉ chi mua tài sản cố định.
          </p>
        </Card>
      </div>
      <StatementTable title="lưu chuyển tiền tệ" rows={d.tables.cash_flow} periods={d.periods} />
    </div>
  );
}

// ------------------------------------------------------------------ Sức khỏe tài chính

export function metricText(m: FinancialSignal["metrics"][number]): string {
  if (m.unit === "change") return fmtPct2(m.value);
  if (m.unit === "pct") return fmtWeight(m.value);
  if (m.unit === "times") return fmtTimes(m.value);
  return fmtCompactVnd(m.value, true);
}

const STATUS: Record<FinancialSignal["status"], { text: string; cls: string }> = {
  flag: { text: "Cần đọc kỹ", cls: "border-notice-warn/40 bg-notice-warn/10 text-notice-warn" },
  ok: { text: "Không thấy", cls: "border-line bg-raised text-fg-2" },
  na: { text: "Chưa đủ số liệu", cls: "border-line bg-sunken text-muted" },
};

/** Một dòng dấu hiệu: bấm để mở phần giải thích (dấu hiệu nói gì, đọc thêm mục nào ở thuyết minh, bài học). */
function SignalRow({ s, open, onToggle }: { s: FinancialSignal; open: boolean; onToggle: () => void }) {
  const id = `fin-signal-${s.key}`;
  const more = Boolean(s.meaning || s.check);
  return (
    <li className={cx("relative overflow-hidden rounded-lg border", s.status === "flag" ? "border-notice-warn/40 bg-notice-warn/5" : "border-line")}>
      {/* Vạch màu cảnh báo bên trái: dòng có dấu hiệu nổi lên khi lướt danh sách */}
      {s.status === "flag" && <span aria-hidden="true" className="absolute inset-y-0 left-0 w-1 bg-notice-warn" />}
      <button type="button" onClick={onToggle} disabled={!more} aria-expanded={more ? open : undefined} aria-controls={more ? id : undefined}
        className="flex w-full flex-col gap-1 rounded-lg py-2.5 pr-3 pl-4 text-left outline-none hover:bg-sunken/60 focus-visible:ring-2 focus-visible:ring-line-strong disabled:cursor-default">
        {/* Xếp dọc (thẻ nằm cột hẹp 5/12 từ xl): nhãn trạng thái và tên dấu hiệu, quy tắc, rồi số đo */}
        <span className="flex w-full items-start gap-2.5">
          <span className={cx("inline-flex h-6 flex-none items-center gap-1 rounded-md border px-2 text-xs font-semibold", STATUS[s.status].cls)}>
            {s.status === "flag" && <AlertTriangle aria-hidden="true" className="size-3.5" />}{STATUS[s.status].text}
          </span>
          <span className="min-w-0 flex-1 pt-0.5 text-sm leading-5 font-medium text-fg">{s.label}</span>
          {more && <ChevronDown aria-hidden="true" className={cx("mt-1 size-4 flex-none text-muted transition-transform", open && "rotate-180")} />}
        </span>
        <span className="block text-xs text-muted">{s.rule}</span>
        <span className="flex flex-wrap gap-x-3 gap-y-0.5 font-mono text-xs text-fg-2 tabular-nums">
          {s.metrics.map((m) => <span key={m.label} className="whitespace-nowrap"><span className="font-sans text-faint">{m.label} </span>{metricText(m)}</span>)}
        </span>
      </button>
      {more && open && (
        <div id={id} className="flex flex-col gap-2 border-t border-line py-2.5 pr-3 pl-4 text-xs">
          {s.meaning && (
            <p className="m-0"><span className="font-semibold text-fg">Dấu hiệu này nói gì? </span><span className="text-fg-2">{s.meaning}</span></p>
          )}
          {s.check && (
            <p className="m-0"><span className="font-semibold text-fg">Đọc thêm ở thuyết minh: </span><span className="text-fg-2">{s.check}</span></p>
          )}
          {s.lesson_label && <span className="w-fit max-w-full"><LessonChip id={s.lesson} title={lessonTitle(s.lesson_label)} full /></span>}
        </div>
      )}
    </li>
  );
}

const RATIO_COLORS = {
  roe: "var(--color-fin-equity)", roa: "var(--color-fin-asset-2)",
  current: "var(--color-fin-current-ratio)", quick: "var(--color-fin-quick-ratio)",
} as const;

export function HealthPanel({ d }: { d: Data }) {
  const flagged = d.signals.filter((s) => s.status === "flag").length;
  // Dòng "Có dấu hiệu" mở sẵn phần giải thích; dòng khác bấm mới mở
  const [open, setOpen] = useState<Set<string>>(() => new Set(d.signals.filter((s) => s.status === "flag").map((s) => s.key)));
  const toggle = (key: string) => setOpen((o) => {
    const next = new Set(o);
    if (next.has(key)) next.delete(key); else next.add(key);
    return next;
  });
  const hasLiquidity = d.ratios.some((r) => r.current_ratio != null);
  const [filter, setFilter] = useState<FinancialSignal["status"] | "all">("all");
  const counts = { flag: flagged, ok: d.signals.filter((s) => s.status === "ok").length, na: d.signals.filter((s) => s.status === "na").length };
  const shown = filter === "all" ? d.signals : d.signals.filter((s) => s.status === filter);
  const lastRatio = d.ratios[d.ratios.length - 1];
  const chips: { key: FinancialSignal["status"] | "all"; label: string; n: number }[] = [
    { key: "all", label: "Tất cả", n: d.signals.length }, { key: "flag", label: "Cần đọc kỹ", n: counts.flag },
    { key: "ok", label: "Không thấy", n: counts.ok }, { key: "na", label: "Chưa đủ số liệu", n: counts.na },
  ];
  return (
    <div className="flex flex-col gap-4">
      {lastRatio && (
        <dl aria-label={`Chỉ số sức khỏe tài chính ${lastRatio.label ?? ""}`} className="m-0 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          <Kpi card label="ROE 12 tháng" help="Lợi nhuận 12 tháng chia vốn chủ của cổ đông công ty mẹ: mỗi 100 đồng vốn của chủ tạo ra bao nhiêu đồng lợi nhuận."
            sub={lastRatio.label ?? undefined}>{fmtWeight(lastRatio.roe)}</Kpi>
          <Kpi card label="ROA 12 tháng" help="Lợi nhuận 12 tháng chia tổng tài sản bình quân: mỗi 100 đồng tài sản tạo ra bao nhiêu đồng lợi nhuận."
            sub={lastRatio.label ?? undefined}>{fmtWeight(lastRatio.roa)}</Kpi>
          <Kpi card label="Thanh toán hiện hành" help="Tài sản ngắn hạn chia nợ ngắn hạn. Từ 1 lần trở lên là đủ phủ nợ tới hạn trong năm; mốc hợp lý khác nhau theo ngành."
            sub="Cuối kỳ">{fmtTimes(lastRatio.current_ratio)}</Kpi>
          <Kpi card label="Thanh toán nhanh" help="(Tài sản ngắn hạn − hàng tồn kho) chia nợ ngắn hạn: bỏ hàng tồn kho vì khó đổi thành tiền ngay."
            sub="Cuối kỳ">{fmtTimes(lastRatio.quick_ratio)}</Kpi>
        </dl>
      )}
      <div className={BENTO}>
      <Card labelledBy="fin-signals" className={cx("lg:col-span-2 xl:col-span-5", flagged > 0 && "border-notice-warn/40")}>
        <ChartHeader id="fin-signals">Dấu hiệu cần đọc kỹ</ChartHeader>
        {/* Tóm tắt trên cùng: số dấu hiệu đang bật ở kỳ gần nhất và tên từng dấu hiệu, màu cảnh báo khi có */}
        <div role="status" className={cx("flex items-start gap-3 rounded-lg border px-3 py-2.5",
          flagged ? "border-notice-warn/40 bg-notice-warn/10" : "border-line bg-sunken")}>
          {flagged
            ? <AlertTriangle aria-hidden="true" className="mt-0.5 size-5 flex-none text-notice-warn" />
            : <CheckCircle2 aria-hidden="true" className="mt-0.5 size-5 flex-none text-muted" />}
          <div className="flex min-w-0 flex-col gap-0.5">
            <span className="text-sm font-semibold text-fg">
              {flagged
                ? <><span className="font-mono text-notice-warn tabular-nums">{flagged}</span>/{d.signals.length} dấu hiệu xuất hiện{lastRatio?.label ? ` ở ${lastRatio.label}` : " ở kỳ gần nhất"}</>
                : `Không thấy dấu hiệu nào trong ${d.signals.length} dấu hiệu${lastRatio?.label ? ` ở ${lastRatio.label}` : ""}`}
            </span>
            {flagged > 0 && <span className="text-xs text-fg-2">{d.signals.filter((x) => x.status === "flag").map((x) => x.label).join(" · ")}</span>}
            <span className="text-xs text-muted">Mỗi dấu hiệu là một câu hỏi để đọc thêm thuyết minh báo cáo, không phải kết luận về doanh nghiệp. Bấm vào dòng để xem giải thích.</span>
          </div>
        </div>
        <div role="group" aria-label="Lọc dấu hiệu" className="flex flex-wrap gap-2">
          {chips.filter((c) => c.key === "all" || c.n > 0 || filter === c.key).map((c) => (
            <button key={c.key} type="button" aria-pressed={filter === c.key} onClick={() => setFilter(c.key)}
              className={cx("inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors",
                filter === c.key ? "border-pos/50 bg-pos-soft text-pos" : "border-line text-fg-2 hover:border-line-strong hover:text-fg")}>
              {c.label}<span className="font-mono tabular-nums opacity-80">{c.n}</span>
            </button>
          ))}
        </div>
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {shown.length ? shown.map((s) => <SignalRow key={s.key} s={s} open={open.has(s.key)} onToggle={() => toggle(s.key)} />)
            : <li className="rounded-lg border border-dashed border-line px-3 py-4 text-center text-sm text-muted">Không có dấu hiệu nào ở nhóm này.</li>}
        </ul>
      </Card>
      <div className="grid grid-cols-1 gap-4 lg:col-span-2 lg:grid-cols-2 xl:col-span-7 xl:grid-cols-1">
        <Card labelledBy="fin-roe">
          <ChartHeader id="fin-roe">Hiệu quả sử dụng vốn (ROE và ROA)</ChartHeader>
          <ComboChart
            toggleable
            points={d.ratios}
            label="ROE và ROA 12 tháng theo kỳ (%)"
            barUnit="%" barTick={fmtRate}
            bar={[
              { key: "roe", label: "ROE (lợi nhuận / vốn chủ)", color: RATIO_COLORS.roe, get: (p) => p.roe },
              { key: "roa", label: "ROA (lợi nhuận / tài sản)", color: RATIO_COLORS.roa, get: (p) => p.roa },
            ]}
            footer={(p) => (
              <span className="flex flex-col text-[10px] leading-tight tracking-tighter sm:text-[11px] sm:tracking-normal">
                <span style={{ color: RATIO_COLORS.roe }}>{fmtDec1(p.roe)}</span>
                <span style={{ color: RATIO_COLORS.roa }}>{fmtDec1(p.roa)}</span>
              </span>
            )}
            tooltip={(p) => (
              <>
                <span className="font-semibold text-fg">{p.label}</span>
                <span>ROE 12 tháng: <b className="font-mono text-fg tabular-nums">{fmtWeight(p.roe)}</b></span>
                <span>ROA 12 tháng: <b className="font-mono text-fg tabular-nums">{fmtWeight(p.roa)}</b></span>
              </>
            )}
          />
          <p className="m-0 text-xs text-muted">
            Số dưới mỗi kỳ là ROE (trên) và ROA (dưới), đơn vị %. Tính theo lợi nhuận 12 tháng chia vốn chủ của cổ đông công ty mẹ
            và tổng tài sản bình quân đầu và cuối 12 tháng.
          </p>
        </Card>
        <Card labelledBy="fin-liquidity">
          <ChartHeader id="fin-liquidity">Khả năng thanh toán qua các kỳ</ChartHeader>
          {hasLiquidity ? (
            <LineSeries
              toggleable
              points={d.ratios}
              label="Hệ số thanh toán hiện hành và thanh toán nhanh theo kỳ (lần), mốc 1,0 lần"
              fmt={fmtTimes} tick={fmtDec1}
              refLine={{ value: 1, label: "Mốc 1,0 lần", color: "var(--color-fin-caution)" }}
              series={[
                { key: "current", label: "Thanh toán hiện hành", color: RATIO_COLORS.current, get: (p) => p.current_ratio ?? null },
                { key: "quick", label: "Thanh toán nhanh", color: RATIO_COLORS.quick, get: (p) => p.quick_ratio ?? null },
              ]}
            />
          ) : <p className="m-0 text-sm text-muted">Thiếu số tài sản, nợ ngắn hạn nên chưa vẽ được.</p>}
          <p className="m-0 text-xs text-muted">
            Hiện hành = tài sản ngắn hạn / nợ ngắn hạn; nhanh = (tài sản ngắn hạn − hàng tồn kho) / nợ ngắn hạn, cuối mỗi kỳ. Đường
            trên mốc 1,0 lần là tài sản (không tính tồn kho với hệ số nhanh) đủ phủ nợ ngắn hạn.
          </p>
        </Card>
      </div>
      </div>
    </div>
  );
}
