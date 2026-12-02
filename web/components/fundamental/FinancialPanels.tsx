"use client";

// Bốn tab báo cáo tài chính của trang Phân tích cơ bản: Kết quả kinh doanh, Cân đối kế toán, Lưu chuyển tiền tệ, Sức khỏe
// tài chính. Mỗi tab: một hình chính (thác lợi nhuận, cán cân, cầu dòng tiền, dấu hiệu cần đọc kỹ), cột theo kỳ, bảng số
// đầy đủ mở khi cần. Mọi con số do API tính (wyckoff/financials.py), giao diện chỉ định dạng.
import Link from "next/link";
import { useState } from "react";
import { MamMascot } from "@/components/common/MamMascot";
import { Card, Eyebrow, cx } from "@/components/ui/Card";
import { HelpTip } from "@/components/ui/HelpTip";
import { fmtCompactVnd, fmtDec1, fmtPct2, fmtTimes, fmtTy, fmtWeight } from "@/lib/format";
import type { FinancialPart, Financials, FinancialSignal, StatementRow } from "@/lib/types";
import { BarSeries, ComboChart, StackColumn, Waterfall } from "./charts";

type Data = Required<Pick<Financials, "income" | "balance" | "cashflow" | "ratios" | "signals" | "tables" | "periods">>;

const tone = (x: number | null | undefined) => (x == null || x === 0 ? "text-fg" : x > 0 ? "text-pos" : "text-neg");
const money = (v: number) => fmtCompactVnd(v, true);

function Kpi({ label, help, children, sub, card = false }: {
  label: string; help: string; children: React.ReactNode; sub?: React.ReactNode;
  /** Thẻ đứng riêng ngoài Card (hàng chỉ số của tab Kết quả kinh doanh): viền và nền như Card */
  card?: boolean;
}) {
  return (
    <div className={cx("flex min-w-0 flex-col gap-1", card ? "rounded-xl border border-line bg-surface px-4 py-3" : "rounded-lg bg-sunken px-3 py-3")}>
      <dt className="flex items-center gap-1 text-xs text-muted">{label}<HelpTip term={label}>{help}</HelpTip></dt>
      <dd className="m-0 truncate font-mono text-base font-semibold tabular-nums">{children}</dd>
      {sub && <span className="truncate text-xs text-muted">{sub}</span>}
    </div>
  );
}

/** Bảng số đầy đủ của một báo cáo (tỷ đồng), đóng sẵn. */
function StatementTable({ title, rows, periods }: { title: string; rows: StatementRow[]; periods: Data["periods"] }) {
  if (!rows.length) return null;
  return (
    <details className="group rounded-lg border border-line">
      <summary className="flex cursor-pointer list-none items-center justify-between px-3 py-2.5 text-sm font-medium text-fg-2 hover:text-fg">
        Xem bảng {title} đầy đủ
        <span aria-hidden="true" className="text-muted transition-transform group-open:rotate-180">▾</span>
      </summary>
      <div className="overflow-x-auto border-t border-line">
        <table className="w-full min-w-[640px] border-collapse text-xs">
          <thead>
            <tr className="text-muted">
              <th scope="col" className="sticky left-0 bg-surface px-3 py-2 text-left font-medium">Chỉ tiêu (tỷ đồng)</th>
              {periods.map((p) => <th key={p.period} scope="col" className="px-2 py-2 text-right font-medium whitespace-nowrap">{p.label}</th>)}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-t border-line/60">
                <th scope="row" className={cx("sticky left-0 bg-surface px-3 py-1.5 text-left font-normal", r.level <= 1 ? "font-semibold text-fg" : "pl-6 text-fg-2")}>{r.name}</th>
                {r.values.map((v, i) => <td key={periods[i]?.period ?? i} className="px-2 py-1.5 text-right font-mono whitespace-nowrap tabular-nums">{fmtTy(v)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

// ------------------------------------------------------------------ Kết quả kinh doanh

export function IncomePanel({ d }: { d: Data }) {
  const inc = d.income;
  const k = inc.kpis;
  return (
    <div className="flex flex-col gap-4">
      <Card labelledBy="fin-income-waterfall">
        <Eyebrow id="fin-income-waterfall">Từ 100 đồng doanh thu còn lại bao nhiêu lợi nhuận · {inc.label ?? "—"}</Eyebrow>
        {inc.waterfall.length ? (
          <Waterfall
            steps={inc.waterfall}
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
      {inc.insight && (
        <aside aria-label="Nhận xét nhanh" className="flex items-start gap-3 rounded-xl border border-line bg-surface px-4 py-3">
          <MamMascot size="xs" className="flex-none" />
          <div className="flex min-w-0 flex-col gap-1 text-sm">
            <span className="text-xs font-semibold text-muted">Nhận xét nhanh · {inc.label}</span>
            <p className="m-0 text-fg">{inc.insight.text}</p>
            <Link href={`/khoa-hoc/co-ban/${inc.insight.lesson}`} className="w-fit text-xs font-medium text-pos hover:underline">
              Đọc thêm: {inc.insight.lesson_label} →
            </Link>
          </div>
        </aside>
      )}
      <dl aria-label={`Chỉ số kết quả kinh doanh ${inc.label ?? ""}`} className="m-0 grid grid-cols-2 gap-4 lg:grid-cols-4">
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
      <Card labelledBy="fin-income-series">
        <Eyebrow id="fin-income-series">Doanh thu và lợi nhuận qua các kỳ</Eyebrow>
        <ComboChart
          points={inc.series}
          label="Doanh thu thuần (cột, trục trái) và lợi nhuận sau thuế (đường, trục phải) theo kỳ"
          bar={{ key: "revenue", label: "Doanh thu thuần", color: "var(--color-fin-revenue)", get: (p) => p.revenue }}
          line={{ key: "net", label: "Lợi nhuận sau thuế", color: "var(--color-fin-profit)", get: (p) => p.net_profit }}
          footer={(p) => <span title="Biên gộp">{fmtWeight(p.gross_margin)}</span>}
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
          chúng. Số dưới mỗi kỳ là biên lợi nhuận gộp.
        </p>
        <StatementTable title="kết quả kinh doanh" rows={d.tables.income_statement} periods={d.periods} />
      </Card>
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

export function BalancePanel({ d }: { d: Data }) {
  const bal = d.balance;
  const history = bal.history;
  const [pick, setPick] = useState<string | null>(null);
  const shown = history.find((h) => h.period === pick) ?? history[history.length - 1];
  const idx = shown ? history.indexOf(shown) : -1;
  const last = bal.series[bal.series.length - 1];
  return (
    <div className="flex flex-col gap-4">
      <Card labelledBy="fin-balance">
        <Eyebrow id="fin-balance">Cán cân: công ty có gì và lấy tiền từ đâu · {shown?.label ?? "—"}</Eyebrow>
        {shown ? (
          <>
            <div className="flex flex-col gap-5 sm:flex-row">
              <StackColumn title="Tài sản" parts={shown.assets as FinancialPart[]} colors={BALANCE_COLORS} money={money} />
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
            <p className="m-0 text-xs text-muted">Hai cột luôn cao bằng nhau: mọi tài sản đều được tài trợ bằng nợ hoặc vốn của chủ.</p>
          </>
        ) : <p className="m-0 text-sm text-muted">Chưa có bảng cân đối kế toán.</p>}
        <dl className="m-0 grid grid-cols-2 gap-2 md:grid-cols-4">
          <Kpi label="Tổng tài sản" help="Tổng cộng tài sản cuối kỳ.">{fmtCompactVnd(last?.total_assets, true)}</Kpi>
          <Kpi label="Nợ phải trả / vốn chủ" help="Nợ phải trả chia vốn chủ sở hữu: mỗi đồng vốn của chủ đi kèm bao nhiêu đồng nợ (gồm cả nợ không lãi như phải trả người bán).">
            {fmtTimes(last?.liabilities_to_equity)}
          </Kpi>
          <Kpi label="Thanh toán hiện hành" help="Tài sản ngắn hạn chia nợ ngắn hạn. Trên 1 là có đủ tài sản ngắn hạn để trả nợ tới hạn trong năm; mốc này khác nhau theo ngành.">
            {fmtTimes(last?.current_ratio)}
          </Kpi>
          <Kpi label="Vốn chủ sở hữu" help="Vốn chủ sở hữu cuối kỳ (gồm cả lợi ích cổ đông không kiểm soát).">{fmtCompactVnd(last?.equity, true)}</Kpi>
        </dl>
      </Card>
      <Card labelledBy="fin-balance-series">
        <Eyebrow id="fin-balance-series">Nợ và vốn chủ qua các kỳ</Eyebrow>
        <BarSeries
          points={bal.series}
          label="Nợ phải trả và vốn chủ sở hữu theo kỳ"
          series={[
            { key: "liab", label: "Nợ phải trả", color: "var(--color-fin-liab-short)", get: (p) => p.liabilities },
            { key: "equity", label: "Vốn chủ sở hữu", color: "var(--color-fin-equity)", get: (p) => p.equity },
          ]}
          footer={(p) => fmtTimes(p.liabilities_to_equity)}
        />
        <p className="m-0 text-xs text-muted">Số dưới mỗi kỳ là nợ phải trả trên vốn chủ.</p>
        <StatementTable title="cân đối kế toán" rows={d.tables.balance_sheet} periods={d.periods} />
      </Card>
    </div>
  );
}

// ------------------------------------------------------------------ Lưu chuyển tiền tệ

export function CashflowPanel({ d }: { d: Data }) {
  const cf = d.cashflow;
  return (
    <div className="flex flex-col gap-4">
      <Card labelledBy="fin-cash-bridge">
        <Eyebrow id="fin-cash-bridge">Tiền đi đâu trong kỳ · {cf.label ?? "—"}</Eyebrow>
        {cf.bridge.length ? (
          <Waterfall
            steps={cf.bridge}
            label={`Cầu dòng tiền ${cf.label}: ${cf.bridge.map((s) => `${s.label} ${fmtCompactVnd(s.value, true)}`).join(", ")}`}
            value={(s) => `${s.kind === "step" && s.value > 0 ? "+" : ""}${fmtCompactVnd(s.value, true)}`}
            totalColor={() => "var(--color-fin-asset-2)"}
          />
        ) : <p className="m-0 text-sm text-muted">Kỳ này thiếu số dòng tiền nên chưa vẽ được.</p>}
        <p className="m-0 text-xs text-muted">Tiền đầu kỳ cộng tiền thu chi từ kinh doanh, đầu tư, tài chính thành tiền cuối kỳ.</p>
        <dl className="m-0 grid grid-cols-2 gap-2 md:grid-cols-3">
          <Kpi label="Tiền từ kinh doanh 12 tháng" help="Lưu chuyển tiền thuần từ hoạt động kinh doanh cộng 4 quý gần nhất (hoặc cả năm).">
            <span className={tone(cf.cfo_ttm)}>{fmtCompactVnd(cf.cfo_ttm, true)}</span>
          </Kpi>
          <Kpi label="Lợi nhuận sau thuế 12 tháng" help="Lợi nhuận sau thuế cộng 4 quý gần nhất (hoặc cả năm).">
            <span className={tone(cf.net_profit_ttm)}>{fmtCompactVnd(cf.net_profit_ttm, true)}</span>
          </Kpi>
          <Kpi label="Tiền kinh doanh / lợi nhuận" help="Dòng tiền kinh doanh 12 tháng chia lợi nhuận sau thuế 12 tháng: gần 1 hoặc hơn là lợi nhuận đã thành tiền. Lợi nhuận âm thì không tính.">
            {fmtTimes(cf.cfo_to_profit)}
          </Kpi>
        </dl>
      </Card>
      <Card labelledBy="fin-cash-series">
        <Eyebrow id="fin-cash-series">Lợi nhuận so với tiền thật thu về</Eyebrow>
        <BarSeries
          points={cf.series}
          label="Lợi nhuận sau thuế và dòng tiền kinh doanh theo kỳ"
          series={[
            { key: "profit", label: "Lợi nhuận sau thuế", color: "var(--color-fin-profit)", get: (p) => p.net_profit },
            { key: "cfo", label: "Tiền từ kinh doanh", color: "var(--color-fin-revenue)", get: (p) => p.operating },
          ]}
          footer={(p) => <span className={tone(p.after_investing)} title="Tiền kinh doanh cộng tiền đầu tư">{fmtCompactVnd(p.after_investing, true)}</span>}
        />
        <p className="m-0 text-xs text-muted">Cột âm màu đỏ. Số dưới mỗi kỳ là tiền từ kinh doanh cộng tiền đầu tư (còn lại sau khi chi đầu tư).</p>
        <StatementTable title="lưu chuyển tiền tệ" rows={d.tables.cash_flow} periods={d.periods} />
      </Card>
    </div>
  );
}

// ------------------------------------------------------------------ Sức khỏe tài chính

function metricText(m: FinancialSignal["metrics"][number]): string {
  if (m.unit === "change") return fmtPct2(m.value);
  if (m.unit === "pct") return fmtWeight(m.value);
  if (m.unit === "times") return fmtTimes(m.value);
  return fmtCompactVnd(m.value, true);
}

const STATUS: Record<FinancialSignal["status"], { text: string; cls: string }> = {
  flag: { text: "Có dấu hiệu", cls: "border-event/40 bg-event/10 text-event" },
  ok: { text: "Không thấy", cls: "border-line bg-raised text-fg-2" },
  na: { text: "Chưa đủ số liệu", cls: "border-line bg-sunken text-muted" },
};

export function HealthPanel({ d }: { d: Data }) {
  const flagged = d.signals.filter((s) => s.status === "flag").length;
  return (
    <div className="flex flex-col gap-4">
      <Card labelledBy="fin-signals">
        <Eyebrow id="fin-signals">Dấu hiệu cần đọc kỹ</Eyebrow>
        <p className="m-0 text-sm text-fg-2">
          {flagged ? `${flagged} dấu hiệu xuất hiện ở kỳ gần nhất.` : "Kỳ gần nhất không thấy dấu hiệu nào trong danh sách."}{" "}
          Mỗi dấu hiệu là một câu hỏi để đọc thêm thuyết minh báo cáo, không phải kết luận về doanh nghiệp.
        </p>
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {d.signals.map((s) => (
            <li key={s.key} className="flex flex-col gap-1.5 rounded-lg border border-line px-3 py-2.5 sm:flex-row sm:items-center sm:gap-3">
              <span className={cx("inline-flex h-6 w-fit flex-none items-center rounded-md border px-2 text-xs font-semibold", STATUS[s.status].cls)}>
                {STATUS[s.status].text}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-fg">{s.label}</span>
                <span className="block text-xs text-muted">{s.rule}</span>
              </span>
              <span className="flex flex-wrap gap-x-3 gap-y-0.5 font-mono text-xs text-fg-2 tabular-nums">
                {s.metrics.map((m) => <span key={m.label} className="whitespace-nowrap"><span className="font-sans text-faint">{m.label} </span>{metricText(m)}</span>)}
              </span>
            </li>
          ))}
        </ul>
      </Card>
      <Card labelledBy="fin-roe">
        <Eyebrow id="fin-roe">Hiệu quả sử dụng vốn</Eyebrow>
        <BarSeries
          points={d.ratios}
          label="ROE và ROA theo kỳ"
          series={[
            { key: "roe", label: "ROE (lợi nhuận / vốn chủ)", color: "var(--color-fin-equity)", get: (p) => p.roe },
            { key: "roa", label: "ROA (lợi nhuận / tài sản)", color: "var(--color-fin-asset-2)", get: (p) => p.roa },
          ]}
          footer={(p) => fmtWeight(p.roe)}
        />
        <p className="m-0 text-xs text-muted">
          Tính theo lợi nhuận 12 tháng chia vốn chủ (của cổ đông công ty mẹ) và tổng tài sản bình quân đầu và cuối 12 tháng. Số dưới mỗi kỳ là ROE.
        </p>
      </Card>
    </div>
  );
}
