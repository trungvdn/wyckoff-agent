"use client";

// Tab Danh mục của Đầu tư giả lập (#85, docs/paper-trading.md#danh-mục): các mã đang giữ so với quy tắc bán tự đặt. Mọi con số do
// /api/paper/portfolio tính (wyckoff/paper/holdings.py). Từ trên xuống: giá trị cổ phiếu và ba số chính, dải tỷ trọng (cùng
// màu với biểu đồ tròn của tab Tài sản), rồi ba phần: Vị thế (Cần xem lại, từng mã với thước chốt lỗ tới chốt lãi), Cân tỷ trọng,
// Thử kịch bản. Hai phần sau tải số riêng khi mở lần đầu và giữ sống để không mất tỷ trọng đang chỉnh.
// Tab giữ sống (PaperTabShell): quay lại tab hoặc đổi tài khoản thì tải lại, giữ số cũ (làm mờ) tới khi số mới về; trong
// phiên thì tự tải lại theo giá trực tiếp.
import { useCallback, useEffect, useMemo, useState } from "react";
import { Card, CardHeader, cx } from "@/components/ui/Card";
import { HelpTip } from "@/components/ui/HelpTip";
import { UnderlineTabs } from "@/components/ui/UnderlineTabs";
import { getPaperPortfolio, withPaperAccount } from "@/lib/api";
import { fmtDate, fmtDateTime, fmtInt, fmtMoney, fmtPct2, fmtPnl, fmtWeight } from "@/lib/format";
import { PAPER_HREF } from "@/lib/market";
import { rememberPaperTab } from "@/lib/paperTabCache";
import type { PaperHoldingRule, PaperPortfolio, PaperSide } from "@/lib/types";
import { partCls, REST_CLS } from "./assets/colors";
import { Title } from "./assets/parts";
import { pnlTone } from "./labels";
import { LoadError } from "./LoadError";
import { usePaperAccount } from "./PaperAccount";
import { PaperRuleDialog } from "./PaperRuleDialog";
import { onPaperTabClick, usePaperTabActivated, usePaperTabActive, useSendToOrder } from "./PaperTabShell";
import { HoldingRow, HoldingsHead } from "./portfolio/HoldingRow";
import { scaleOf } from "./portfolio/Ladder";
import { RebalanceCard } from "./portfolio/RebalanceCard";
import { ReviewCard } from "./portfolio/ReviewCard";
import { ScenarioCard } from "./portfolio/ScenarioCard";
import { EmptyState } from "./ui/EmptyState";

const LIVE_MS = 5000;
type Part = "positions" | "rebalance" | "scenario";
const PARTS: { key: Part; label: string }[] = [{ key: "positions", label: "Vị thế" }, { key: "rebalance", label: "Cân tỷ trọng" }, { key: "scenario", label: "Thử kịch bản" }];

/** `latest`: số mới do PaperTabShell tải sau khi đã hiện bản cache. */
export function PaperPortfolioView({ initial, latest = null }: { initial: PaperPortfolio; latest?: PaperPortfolio | null }) {
  const account = usePaperAccount();
  const sendToOrder = useSendToOrder();
  const active = usePaperTabActive("portfolio");
  const [view, setView] = useState({ d: initial, account });
  const [error, setError] = useState(false);
  const [tick, setTick] = useState(0);
  const [open, setOpen] = useState<string | null>(null);
  const [rule, setRule] = useState<{ symbol: string; rule: PaperHoldingRule | null } | null>(null);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  const [part, setPart] = useState<Part>("positions");
  const [seen, setSeen] = useState<ReadonlySet<Part>>(new Set());
  const [visit, setVisit] = useState(0);      // quay lại tab: Cân tỷ trọng, Thử kịch bản tính lại (không theo nhịp giá 5 giây)
  usePaperTabActivated("portfolio", useCallback(() => { reload(); setVisit((n) => n + 1); }, [reload]));
  const openPart = (p: Part) => { setPart(p); setSeen((s) => new Set(s).add(p)); };
  const [prevAccount, setPrevAccount] = useState(account);
  if (account !== prevAccount) {    // lỗi, dòng đang mở của tài khoản trước không áp cho tài khoản đang tải
    setPrevAccount(account);
    setError(false);
    setOpen(null);
    setRule(null);
  }
  const [prevLatest, setPrevLatest] = useState(latest);
  if (latest !== prevLatest) {
    setPrevLatest(latest);
    if (latest && view.account === account) setView({ d: latest, account });
  }
  useEffect(() => {
    if (tick === 0 && view.account === account) return;
    const ctl = new AbortController();
    getPaperPortfolio(account, ctl.signal)
      .then((d) => { setView({ d, account }); setError(false); })
      .catch(() => { if (!ctl.signal.aborted) setError(true); });
    return () => ctl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick, account]);
  useEffect(() => { if (view.account === account) rememberPaperTab("portfolio", account, view.d); }, [view, account]);
  const d = view.d;
  const live = active && d.live_prices && d.positions.length > 0;
  useEffect(() => {
    if (!live) return;
    const timer = setInterval(() => { if (!document.hidden) reload(); }, LIVE_MS);
    return () => clearInterval(timer);
  }, [live, reload]);

  const dim = view.account !== account;
  const scale = useMemo(() => scaleOf(d.positions), [d.positions]);
  const color = useMemo(() => new Map(d.by_symbol.map((s, i) => [s.key, partCls(s.key, i).bg])), [d.by_symbol]);
  const show = (symbol: string) => {
    setOpen(symbol);
    setPart("positions");
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    requestAnimationFrame(() => document.getElementById(`ma-${symbol}`)?.scrollIntoView({ block: "start", behavior: calm ? "auto" : "smooth" }));
  };
  const order = (symbol: string, side: PaperSide) => sendToOrder(symbol, side);
  const shown = d.closed && part === "rebalance" ? "positions" : part;
  const panel = (p: Part) => ({ id: `danh-muc-${p}`, role: "tabpanel", "aria-labelledby": `danh-muc-tab-${p}`, className: cx("flex min-w-0 flex-col gap-4 sm:gap-5", shown !== p && "hidden") });
  const held = rule && !dim ? d.positions.find((p) => p.symbol === rule.symbol) : null;
  return (
    <main className="flex flex-col gap-4 sm:gap-5" aria-busy={(dim && !error) || undefined}>
      {error && <LoadError onRetry={() => { setError(false); reload(); }}
        message={dim ? "Không tải được danh mục của tài khoản này. Bên dưới vẫn là số của tài khoản trước." : `Chưa cập nhật được danh mục. Đang hiện số lúc ${fmtDateTime(d.as_of)}.`} />}
      <div inert={dim} className={cx("flex min-w-0 flex-col gap-4 transition-opacity sm:gap-5", dim && "opacity-60")}>
        {d.positions.length === 0 ? <NoHoldings d={d} account={account} /> : (
          <>
            <Hero d={d} />
            <WeightStrip d={d} open={open} onPick={show} />
            <UnderlineTabs label="Phần của Danh mục" tabs={PARTS.filter((p) => !d.closed || p.key !== "rebalance").map((p) => ({
              ...p, id: `danh-muc-tab-${p.key}`, controls: `danh-muc-${p.key}`, active: shown === p.key, onClick: () => openPart(p.key) }))} />
            <div {...panel("positions")}>
              <ReviewCard items={d.review} closed={d.closed} onShow={show} onRule={(symbol) => setRule({ symbol, rule: null })} />
              <Card labelledBy="paper-holdings-h" className="gap-3">
                <CardHeader>
                  <Title id="paper-holdings-h">{`${fmtInt(d.positions.length)} mã đang giữ`}</Title>
                  <p className="m-0 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
                    <span>% so với giá vốn</span>
                    <Key cls="h-3.5 w-[3px] bg-neg">Mức chốt lỗ</Key><Key cls="size-2.5 rounded-full bg-fg">Giá hiện tại</Key><Key cls="h-3.5 w-[3px] bg-pos">Mức chốt lãi</Key>
                  </p>
                </CardHeader>
                <div>
                  <HoldingsHead scale={scale} />
                  <ul className="m-0 list-none p-0">
                    {d.positions.map((p) => (
                      <HoldingRow key={p.symbol} p={p} scale={scale} color={color.get(p.symbol) ?? REST_CLS.bg} open={open === p.symbol} closed={d.closed} maxRules={d.max_rules}
                        onToggle={(s) => setOpen((o) => (o === s ? null : s))} onOrder={order} onRule={(symbol, r) => setRule({ symbol, rule: r })} />
                    ))}
                  </ul>
                </div>
              </Card>
            </div>
            {!d.closed && <div {...panel("rebalance")}>{seen.has("rebalance") && <RebalanceCard key={account ?? ""} account={account} visit={visit} color={color} onOrder={(s, side, price, qty) => sendToOrder(s, side, price, qty)} />}</div>}
            <div {...panel("scenario")}>{seen.has("scenario") && <ScenarioCard key={account ?? ""} account={account} visit={visit} />}</div>
          </>
        )}
      </div>
      {rule && held && (
        <PaperRuleDialog symbol={rule.symbol} rule={rule.rule} quantity={held.quantity} onClose={() => setRule(null)} onSaved={() => { setRule(null); reload(); }} />
      )}
    </main>
  );
}

function Key({ cls, children }: { cls: string; children: string }) {
  return <span className="inline-flex items-center gap-1.5"><span aria-hidden="true" className={cx("inline-block", cls)} />{children}</span>;
}

function Hero({ d }: { d: PaperPortfolio }) {
  const r = d.loss_reach;
  return (
    <section aria-labelledby="paper-portfolio-value-h" className="grid grid-cols-2 items-end gap-x-6 gap-y-4 md:max-wide:grid-cols-3 wide:grid-cols-[minmax(0,1.5fr)_repeat(3,minmax(0,1fr))]">
      <div className="col-span-2 min-w-0 md:max-wide:col-span-3 wide:col-span-1">
        <h2 id="paper-portfolio-value-h" className="m-0 text-[15px] font-medium text-muted">Giá trị cổ phiếu</h2>
        <p className="m-0 text-[36px] leading-tight font-semibold tracking-tight whitespace-nowrap text-fg tabular-nums sm:text-[46px]">{fmtMoney(d.stock_value)}</p>
        <p className="m-0 text-sm text-muted"><span className={cx("font-mono font-semibold tabular-nums", pnlTone(d.unrealized_vnd))}>{fmtPnl(d.unrealized_vnd, d.unrealized_pct)}</span> so với giá vốn</p>
      </div>
      <Stat label={d.day_session ? `Phiên ${fmtDate(d.day_session).slice(0, 5)}` : "Phiên này"} value={fmtMoney(d.day_pnl_vnd, true)} tone={d.day_pnl_vnd == null ? "text-muted" : pnlTone(d.day_pnl_vnd)}
        note={d.day_pnl_vnd == null ? "Thiếu giá của một mã" : `${fmtPct2(d.day_pnl_pct)} tài sản ròng`} />
      <Stat label="Tiền khả dụng" value={fmtMoney(d.available_cash)} note={`${fmtWeight(d.cash_pct)} tổng tài sản`} />
      <Stat label="Giảm thêm nếu chạm mức chốt lỗ" className="max-md:col-span-2" value={fmtMoney(r.drop_vnd)} tone={r.drop_vnd ? "text-neg" : "text-muted"}
        help="Giá trị danh mục giảm thêm nếu mọi mã đi từ giá hiện tại xuống mức chốt lỗ gần nhất, chưa gồm phí và thuế. Mã chưa có mức chốt lỗ không nằm trong số này."
        note={r.covered === r.count ? `Tính đủ ${fmtInt(r.count)} mã` : `Mới tính ${fmtInt(r.covered)}/${fmtInt(r.count)} mã có đặt mức`} />
    </section>
  );
}

function Stat({ label, value, note, tone, help, className }: { label: string; value: string; note: string; tone?: string; help?: string; className?: string }) {
  return (
    <dl className={cx("m-0 min-w-0 wide:border-l wide:border-line wide:pl-5", className)}>
      <dt className="flex items-center gap-1 text-[13px] text-muted">{label}{help && <HelpTip term={label} float>{help}</HelpTip>}</dt>
      <dd className={cx("m-0 font-mono text-base font-semibold whitespace-nowrap tabular-nums sm:text-[19px]", tone ?? "text-fg")}>{value}</dd>
      <dd className="m-0 text-xs text-muted tabular-nums">{note}</dd>
    </dl>
  );
}

/** Dải tỷ trọng trên tổng tài sản trước nợ; bấm một mã để mở chi tiết. Phần quá hẹp trên điện thoại vẫn đọc được ở từng dòng. */
function WeightStrip({ d, open, onPick }: { d: PaperPortfolio; open: string | null; onPick: (symbol: string) => void }) {
  return (
    <div role="group" aria-label="Tỷ trọng trong tổng tài sản" className="flex gap-0.5">
      {d.by_symbol.map((s, i) => {
        if (s.value <= 0) return null;
        const fixed = s.key === "cash" || s.key === "other";
        const body = (
          <>
            <span aria-hidden="true" className={cx("block h-6 rounded-[3px]", partCls(s.key, i).bg, open === s.key && "shadow-[inset_0_-4px_0_var(--color-fg)]")} />
            <span className="mt-1.5 block overflow-hidden text-[11px] @max-[30px]:invisible leading-tight sm:text-[13px]">
              <span className="block truncate font-semibold text-fg">{s.key === "cash" ? "Tiền" : s.label}</span>
              <span className="block whitespace-nowrap text-muted tabular-nums @max-[44px]:invisible max-sm:text-[10px]">{fmtWeight(s.pct)}</span>
            </span>
          </>
        );
        const style = { flex: `${s.value} 0 0` };
        return fixed ? <div key={s.key} className="@container min-w-0" style={style}>{body}</div> : (
          <button key={s.key} type="button" onClick={() => onPick(s.key)} style={style}
            aria-label={`${s.label} ${fmtWeight(s.pct)}`} className="@container min-w-0 cursor-pointer rounded-[3px] text-left transition-opacity hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pos">{body}</button>
        );
      })}
    </div>
  );
}

function NoHoldings({ d, account }: { d: PaperPortfolio; account: string | null }) {
  const waiting = d.locked > 0;
  return (
    <Card className="items-center">
      <EmptyState title={waiting ? "Lệnh mua của bạn đang chờ khớp" : "Bạn chưa giữ mã nào"}
        text={waiting ? `Đang phong tỏa ${fmtMoney(d.locked)}. Khi lệnh khớp, mã đó hiện ở đây.` : d.closed ? "Tài khoản giải đã đóng và không còn cổ phiếu nào."
          : "Khi lệnh mua khớp, trang này hiện từng mã, khoảng cách tới mức chốt lãi, chốt lỗ bạn đặt và tỷ trọng trong tài khoản."}
        action={!d.closed && (
          <a href={withPaperAccount(PAPER_HREF, account)} onClick={(e) => onPaperTabClick(e, PAPER_HREF)}
            className="mt-2 inline-flex h-11 items-center rounded-lg bg-pos px-[18px] text-sm font-semibold text-on-pos no-underline transition-colors hover:bg-pos-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pos">
            {waiting ? "Xem ở Đặt lệnh" : "Đặt lệnh mua"}
          </a>
        )} />
    </Card>
  );
}
