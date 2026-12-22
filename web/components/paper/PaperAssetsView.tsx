"use client";

// Tab Tài sản của Đầu tư giả lập (#85, docs/paper-trading.md#tài-sản): mọi con số do /api/paper/assets tính
// (wyckoff/paper/assets.py), giao diện chỉ định dạng theo lib/format.ts. Các thẻ ở components/paper/assets/:
// - Hàng đầu: tài sản ròng, lãi lỗ phiên gần nhất và từ vốn ban đầu, Xuất CSV, Đặt lệnh.
// - Biểu đồ (Tài sản, Hiệu suất, Sụt giảm; theo kỳ; so với VN-Index; dấu lệnh khớp) | danh mục tài sản dạng tròn.
// - Cổ phiếu nắm giữ; nguồn gốc lãi lỗ | lãi lỗ theo mã; lãi lỗ từng phiên | mức độ rủi ro.
// Tài khoản chưa có lệnh khớp nào thì chỉ hiện hàng đầu và hướng dẫn.
// Tab giữ sống (PaperTabShell): đổi kỳ, đổi tài khoản, quay lại tab thì tải lại và giữ số cũ (làm mờ) tới khi số mới về.
import { useEffect, useState } from "react";
import { ExportLink } from "@/components/forward/ForwardTestView";
import { Card, CardHeader, cx } from "@/components/ui/Card";
import { PAPER_EXPORT_ASSETS, getPaperAssets, withPaperAccount } from "@/lib/api";
import { fmtDate, fmtDateTime, fmtMoney, fmtPct2, fmtPnl, fmtSignedDec2 } from "@/lib/format";
import { PAPER_HREF } from "@/lib/market";
import { rememberPaperTab } from "@/lib/paperTabCache";
import type { PaperAssetPeriod, PaperAssets } from "@/lib/types";
import { AllocationCard } from "./assets/AllocationCard";
import { HoldingsCard } from "./assets/HoldingsCard";
import { NavChart, type ChartMode } from "./assets/NavChart";
import { Segmented } from "./assets/parts";
import { BridgeCard, SymbolProfitCard } from "./assets/ProfitCards";
import { RiskCard, SessionsCard } from "./assets/SessionCards";
import { pnlTone } from "./labels";
import { LoadError } from "./LoadError";
import { usePaperAccount } from "./PaperAccount";
import { onPaperTabClick, usePaperTabActivated } from "./PaperTabShell";
import { EmptyState } from "./ui/EmptyState";

const PERIODS: { id: PaperAssetPeriod; label: string; title: string }[] = [
  { id: "7d", label: "7N", title: "7 ngày gần nhất" },
  { id: "1m", label: "1T", title: "1 tháng gần nhất" },
  { id: "3m", label: "3T", title: "3 tháng gần nhất" },
  { id: "quarter", label: "Quý", title: "Từ đầu quý này" },
  { id: "all", label: "Tất cả", title: "Từ lúc mở tài khoản" },
];
const MODES: { id: ChartMode; label: string; title: string }[] = [
  { id: "nav", label: "Tài sản", title: "Tài sản ròng cuối mỗi phiên, đồng" },
  { id: "perf", label: "Hiệu suất", title: "Thay đổi từ đầu kỳ, %" },
  { id: "drawdown", label: "Sụt giảm", title: "Mức thấp hơn đỉnh trước đó trong kỳ, %" },
];

/** `latest`: số mới do PaperTabShell tải sau khi đã hiện bản cache (không dựng lại biểu đồ). */
export function PaperAssetsView({ initial, latest = null }: { initial: PaperAssets; latest?: PaperAssets | null }) {
  const account = usePaperAccount();
  const [period, setPeriod] = useState<PaperAssetPeriod>(initial.period);
  const [view, setView] = useState({ d: initial, account, period: initial.period });
  const [error, setError] = useState(false);
  const [tick, setTick] = useState(0);
  usePaperTabActivated("assets", () => setTick((t) => t + 1));
  const [prevAccount, setPrevAccount] = useState(account);
  if (account !== prevAccount) {    // lỗi của tài khoản trước không áp cho tài khoản đang tải
    setPrevAccount(account);
    setError(false);
  }
  const [prevLatest, setPrevLatest] = useState(latest);
  if (latest !== prevLatest) {
    setPrevLatest(latest);
    if (latest && latest.period === period && view.account === account) setView({ d: latest, account, period });
  }
  const stale = view.account !== account || view.period !== period;
  useEffect(() => {
    if (tick === 0 && view.account === account && view.period === period) return;
    const ctl = new AbortController();
    getPaperAssets(period, account, ctl.signal)
      .then((d) => { setView({ d, account, period }); setError(false); })
      .catch(() => { if (!ctl.signal.aborted) setError(true); });
    return () => ctl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick, account, period]);
  // Bản cho loading.tsx khi quay lại tab (lib/paperTabCache.ts); chỉ ghi khi số đang hiện đúng tài khoản trên URL
  useEffect(() => { if (view.account === account) rememberPaperTab("assets", account, view.d); }, [view, account]);
  const d = view.d;
  const loading = stale && !error;                      // tải lỗi thì thôi chờ: số cũ hiện rõ, kèm thông báo của kỳ nào
  const other = stale && view.account !== account;    // phần không theo kỳ chỉ mờ khi đổi tài khoản
  const shown = PERIODS.find((p) => p.id === view.period)?.label ?? "";
  const failed = view.account !== account ? "Không tải được số liệu của tài khoản này. Bên dưới vẫn là số của tài khoản trước."
    : `Chưa cập nhật được số liệu. Đang hiện kỳ ${shown}, số lúc ${fmtDateTime(d.as_of)}.`;
  const pickPeriod = (p: PaperAssetPeriod) => {
    setPeriod(p);
    if (error) { setError(false); setTick((t) => t + 1); }
  };
  return (
    <main className="flex flex-col gap-4 sm:gap-5" aria-busy={loading || undefined}>
      {error && <LoadError message={failed} onRetry={() => { setError(false); setTick((t) => t + 1); }} />}
      <Hero d={d} account={account} dim={other} />
      {!d.traded ? <FirstSteps d={d} account={account} /> : (
        <>
          <div className="grid min-w-0 grid-cols-1 gap-4 sm:gap-5 wide:grid-cols-12">
            <GrowthCard d={d} period={error && !other ? view.period : period} onPeriod={pickPeriod} dim={loading} />
            <AllocationCard d={d} dim={other} />
          </div>
          <HoldingsCard holdings={d.allocation.holdings} tick={tick} />
          <div className="grid min-w-0 grid-cols-1 gap-4 sm:gap-5 wide:grid-cols-12">
            <BridgeCard d={d} dim={other} />
            <SymbolProfitCard d={d} dim={other} />
            <SessionsCard d={d} dim={loading} />
            <RiskCard d={d} dim={loading} />
          </div>
        </>
      )}
    </main>
  );
}

function OrderLink({ account, children }: { account: string | null; children: string }) {
  return (
    <a href={withPaperAccount(PAPER_HREF, account)} onClick={(e) => onPaperTabClick(e, PAPER_HREF)}
      className="inline-flex h-11 flex-1 items-center justify-center rounded-lg bg-pos px-[18px] text-sm font-semibold whitespace-nowrap text-on-pos no-underline transition-colors hover:bg-pos-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pos sm:flex-none">
      {children}
    </a>
  );
}

function Hero({ d, account, dim }: { d: PaperAssets; account: string | null; dim: boolean }) {
  const { kpi: k, attribution: t } = d;
  return (
    <section aria-labelledby="paper-assets-nav-h" className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
      <div className={cx("min-w-0 transition-opacity", dim && "opacity-60")}>
        <h2 id="paper-assets-nav-h" className="m-0 text-[15px] font-medium text-muted">Tài sản ròng</h2>
        <p className="m-0 text-[38px] leading-tight font-semibold tracking-tight text-fg tabular-nums sm:text-[50px]">{fmtMoney(k.nav)}</p>
        <p className="m-0 mt-1 flex flex-wrap gap-x-6 gap-y-1 text-sm text-muted tabular-nums">
          {d.traded ? (
            <>
              {k.day && <span>Phiên {fmtDate(k.day.date).slice(0, 5)} <Delta vnd={k.day.change} pct={k.day.change_pct} /></span>}
              <span>Từ vốn {fmtMoney(k.capital)} <Delta vnd={t.total} pct={t.total_pct} /></span>
            </>
          ) : "Vốn ban đầu, chưa có lệnh khớp"}
        </p>
      </div>
      {d.traded && (
        <div className="flex gap-2 max-sm:w-full">
          <ExportLink href={withPaperAccount(PAPER_EXPORT_ASSETS, account)} title="Tải tài sản ròng từng phiên từ lúc mở tài khoản, dạng CSV" className="max-sm:flex-1" />
          <OrderLink account={account}>Đặt lệnh</OrderLink>
        </div>
      )}
    </section>
  );
}

function Delta({ vnd, pct }: { vnd: number; pct: number | null }) {
  return <span className={cx("font-mono font-semibold whitespace-nowrap tabular-nums", pnlTone(vnd))}>{fmtPnl(vnd, pct)}</span>;
}

const STEPS = [
  { when: "Sau lệnh đầu tiên", what: "Danh mục tài sản, cổ phiếu đang giữ, khoản sắp về" },
  { when: "Sau 2 phiên", what: "Biểu đồ tài sản, so sánh với VN-Index, lãi lỗ từng phiên" },
  { when: "Sau 20 phiên", what: "Mức biến động và độ nhạy với thị trường" },
];

function FirstSteps({ d, account }: { d: PaperAssets; account: string | null }) {
  const locked = d.allocation.slices.find((s) => s.key === "locked")?.value ?? 0;
  return (
    <Card className="items-center">
      <EmptyState title={locked ? "Lệnh của bạn đang chờ khớp" : "Chưa có giao dịch nào để phân tích"}
        text={locked ? `Đang phong tỏa ${fmtMoney(locked)} cho lệnh mua. Khi lệnh khớp, trang này bắt đầu ghi lại tài sản sau mỗi phiên.`
          : "Đặt lệnh đầu tiên, khi lệnh khớp trang này bắt đầu ghi lại tài sản của bạn sau mỗi phiên."}
        action={<span className="mt-2 flex"><OrderLink account={account}>{locked ? "Xem ở Đặt lệnh" : "Đặt lệnh đầu tiên"}</OrderLink></span>} />
      <dl className="m-0 grid w-full max-w-[860px] gap-4 border-t border-line pt-5 text-sm sm:grid-cols-3 sm:gap-6">
        {STEPS.map((s) => <div key={s.when}><dt className="font-semibold text-fg">{s.when}</dt><dd className="m-0 text-muted">{s.what}</dd></div>)}
      </dl>
    </Card>
  );
}

function GrowthCard({ d, period, onPeriod, dim }: { d: PaperAssets; period: PaperAssetPeriod; onPeriod: (p: PaperAssetPeriod) => void; dim: boolean }) {
  const [mode, setMode] = useState<ChartMode>("nav");
  const k = d.kpi;
  // Trong phiên, chỉ số mới có tới phiên trước: ghi rõ ngày so sánh
  const until = k.index_date && k.index_date !== d.to ? `, tới ${fmtDate(k.index_date).slice(0, 5)}` : "";
  return (
    <Card aria-label="Biểu đồ tài sản" className="gap-4 wide:col-span-8">
      <CardHeader>
        <Segmented label="Cách xem biểu đồ" value={mode} onChange={setMode} options={MODES} />
        <Segmented label="Chọn kỳ" value={period} onChange={onPeriod} options={PERIODS} />
      </CardHeader>
      <NavChart d={d} mode={mode} dim={dim} />
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
        <span className="inline-flex items-center gap-1.5"><span aria-hidden="true" className={cx("h-0.5 w-4 rounded-full", mode === "drawdown" ? "bg-neg" : "bg-nav")} />Tài khoản của bạn</span>
        {d.index_symbol && <span className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="w-4 border-t-2 border-dashed border-benchmark" />{mode === "nav" ? "VN-Index quy đổi cùng vốn đầu kỳ" : "VN-Index"}</span>}
        {d.trades.length > 0 && <span className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="text-[10px] text-pos">▲</span>Mua<span aria-hidden="true" className="ml-2.5 text-[10px] text-neg">▼</span>Bán</span>}
      </div>
      <dl className={cx("m-0 grid grid-cols-2 gap-4 border-t border-line pt-4 transition-opacity sm:grid-cols-4", dim && "opacity-60")}>
        <Stat label="Tài khoản trong kỳ" value={fmtPct2(k.change_pct)} tone={pnlTone(k.change)} note={fmtMoney(k.change, true)} />
        <Stat label="VN-Index cùng kỳ" value={fmtPct2(k.index_change_pct)} tone={k.index_change_pct == null ? "text-muted" : pnlTone(k.index_change_pct)}
          note={k.index_change_pct == null ? "Chưa có dữ liệu chỉ số" : `Mốc so sánh${until || " thị trường"}`} />
        <Stat label="Chênh lệch" value={fmtSignedDec2(k.gap_pct)} unit={k.gap_pct == null ? undefined : "điểm %"} tone={k.gap_pct == null ? "text-muted" : pnlTone(k.gap_pct)}
          note={k.gap_pct == null ? "Cần dữ liệu VN-Index" : `${k.gap_pct > 0 ? "Cao hơn" : k.gap_pct < 0 ? "Thấp hơn" : "Bằng"} VN-Index${until}`} />
        <Stat label="Sụt giảm lớn nhất" value={fmtPct2(k.max_drawdown_pct)} tone={k.max_drawdown_pct ? "text-neg" : "text-fg"}
          note={k.max_drawdown_date ? `Ngày ${fmtDate(k.max_drawdown_date)}` : "Chưa giảm khỏi đỉnh"} />
      </dl>
    </Card>
  );
}

function Stat({ label, value, unit, tone, note }: { label: string; value: string; unit?: string; tone: string; note: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-[13px] text-muted">{label}</dt>
      <dd className={cx("m-0 font-mono text-base font-semibold whitespace-nowrap tabular-nums sm:text-[19px]", tone)}>
        {value}{unit && <span className="ml-1 font-sans text-xs font-medium">{unit}</span>}
      </dd>
      <dd className="m-0 text-xs text-muted tabular-nums">{note}</dd>
    </div>
  );
}
