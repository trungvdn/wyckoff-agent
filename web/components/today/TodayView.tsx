// Trang "Hôm nay": gom số liệu từ các trang khác thành hai cột cân nhau. Chỉ mô tả trạng thái và quy tắc đạt hay chưa,
// không xếp hạng, không khuyến nghị mua bán. Mỗi khối tự báo lỗi riêng, khối khác vẫn hiện.
import Link from "next/link";
import type { ReactNode } from "react";
import {
  ArrowRight, ChartLine, ChartNoAxesCombined, Eye, Funnel, GraduationCap, Lock, ShieldCheck, Trophy, Users, Wallet,
} from "lucide-react";
import { PLAN_REQUIRED } from "@/components/billing/PlanRequired";
import { StatusPill } from "@/components/layout/Header";
import { SetStatus } from "@/components/layout/StatusContext";
import { INDEX_NAME, TREND, signColor } from "@/components/market/trend";
import { PRICE_STATE_CLS, pnlTone } from "@/components/paper/labels";
import { RuleBadges } from "@/components/portfolio/RulesPanel";
import { cx } from "@/components/ui/Card";
import { fmtBoardPrice, fmtDate, fmtInt, fmtMillion, fmtMoney, fmtPct2, fmtPnl, fmtPrice, fmtWeekdayDate } from "@/lib/format";
import {
  BILLING_HREF, CONTESTS_HREF, COURSE_HREF, MARKET_HREF, PAPER_BOARD_HREF, PAPER_HREF, PORTFOLIO_HREF, SCREENER_HREF, WATCHLIST_HREF,
  contestHref, courseHref, lessonHref, paperOrderHref, screenerFilterHref, symbolHref,
} from "@/lib/market";
import {
  attentionRows, changeText, changedRows, daysBetween, filterDiffs, greetName, greeting, mergeFresh, nearDetail, nearRules, readyRules, ruleDetail, stageEntries,
  topMovers, vnClock, vnHour, vnToday,
} from "@/lib/today";
import type {
  ContestOverviewItem, ContestsOverview, CourseOutline, CourseProgress, CourseSummary, HoldingChange, HoldingRow, MarketOverview, PaperOverview, PaperPosition,
  Portfolio, SavedFilter, ScanData, ScanRow, Watchlist,
} from "@/lib/types";
import { TodayMarketLive } from "./TodayMarket";
import { TodayTabs } from "./TodayTabs";

/** Dữ liệu của một khối, hoặc thông báo lỗi khi API của khối đó không trả được. */
export type Section<T> = { ok: true; data: T } | { ok: false; error: string; code?: string };

export interface TodayData {
  market: Section<MarketOverview>;
  portfolio: Section<Portfolio>;
  watchlist: Section<Watchlist>;
  scan: Section<{ latest: ScanData; previous: ScanData | null; saved: SavedFilter[] }>;
  paper: Section<PaperOverview>;
  contests: Section<ContestsOverview>;
  course: Section<{ courses: CourseSummary[]; outline: CourseOutline; progress: CourseProgress } | null>;
  /** Tên đăng nhập cho lời chào; null khi chưa bật đăng nhập hoặc không đọc được phiên */
  username: string | null;
}

const MAX_CHIPS = 12;
const MAX_POSITIONS = 6;
const MAX_CHANGES = 6;
const MAX_MOVERS = 5;
const SPARK_BARS = 20;
const ICON = "size-5 shrink-0";

const paperRuleHref = (symbol: string) => paperOrderHref(symbol, true);

function Chevron() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="9 6 15 12 9 18" />
    </svg>
  );
}

function MoreLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-pos hover:text-pos-hover">
      {children}
      <Chevron />
    </Link>
  );
}

/** Nút chính trong thẻ (Vào giải đấu, Học tiếp): nền xanh, mũi tên. */
function ActionLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href}
      className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg bg-pos px-4 text-sm font-semibold whitespace-nowrap text-on-pos shadow-lg shadow-pos/20 transition-colors hover:bg-pos-hover">
      {children}
      <ArrowRight aria-hidden="true" className="size-4" />
    </Link>
  );
}

/** Thẻ của trang: nền chuyển sắc, quầng sáng xanh góc trên, tiêu đề in hoa kèm icon. `grow` kéo thẻ cuối mỗi cột cho hai
 *  cột cao bằng nhau ở màn hình rộng. */
function Panel({ id, title, icon, link, grow, className, children }: {
  id: string; title: ReactNode; icon: ReactNode; link?: ReactNode; grow?: boolean; className?: string; children: ReactNode;
}) {
  return (
    <section aria-labelledby={id}
      className={cx(
        "relative isolate flex min-w-0 flex-col gap-4 overflow-hidden rounded-2xl border border-line bg-linear-to-br from-surface to-sunken p-4 shadow-xl shadow-black/15 sm:p-5",
        grow && "wide:flex-1", className,
      )}>
      <span aria-hidden="true" className="pointer-events-none absolute -top-28 -right-20 -z-10 size-72 rounded-full bg-pos/10 blur-3xl" />
      <div className="-my-2 flex flex-wrap items-center justify-between gap-x-3">
        <h2 id={id} className="m-0 flex min-h-11 items-center gap-2.5 text-[13px] font-bold tracking-[0.06em] text-fg uppercase sm:text-sm">
          <span className="text-pos">{icon}</span>
          {title}
        </h2>
        {link}
      </div>
      {children}
    </section>
  );
}

/** Tiêu đề nhỏ của một phần trong thẻ. */
function SubHead({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
      <h3 className="m-0 text-[13px] font-semibold text-fg-2">{children}</h3>
      {aside && <span className="text-xs text-muted">{aside}</span>}
    </div>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="m-0 text-[13px] text-fg-2">{children}</p>;
}

/** Khối cần gói (#36): ổ khóa, một dòng giải thích và link mũi tên Nâng cấp gói (không dùng nút hộp: cột phải có hai khối
 *  cần gói đứng gần nhau). */
function PlanNotice({ message }: { message: string }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-xl border border-line bg-sunken/60 px-3.5 py-3">
      <p className="m-0 flex min-w-0 flex-1 basis-52 items-start gap-2 text-[13px] text-fg-2">
        <Lock aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-faint" />
        {message}
      </p>
      <Link href={BILLING_HREF} className="flex min-h-11 shrink-0 items-center gap-1 text-xs font-medium text-cta hover:text-cta-hover">
        Nâng cấp gói
        <ArrowRight aria-hidden="true" className="size-3.5" />
      </Link>
    </div>
  );
}

function Failed({ message, code }: { message: string; code?: string }) {
  if (code === PLAN_REQUIRED) return <PlanNotice message={message} />;
  return <p role="alert" className="m-0 text-event">Không tải được: {message}</p>;
}

function SymbolLink({ symbol, href }: { symbol: string; href?: string }) {
  return (
    <Link href={href ?? symbolHref(symbol)} className="inline-flex min-h-11 items-center font-mono text-base font-semibold hover:text-pos">
      {symbol}
    </Link>
  );
}

/** Nhãn nguồn của một mã: Nắm giữ (Danh mục) hay tài khoản Đầu tư giả lập. */
function SourceTag({ children }: { children: ReactNode }) {
  return <span className="inline-flex h-5 items-center rounded bg-raised px-1.5 text-[11px] font-medium text-muted">{children}</span>;
}

// ── Hàng đầu trang ────────────────────────────────────────────────────────────

function marketInline(s: Section<MarketOverview>): ReactNode {
  if (!s.ok) return <span className="text-muted">Chưa tải được VN-Index</span>;
  const d = s.data;
  return (
    <span>
      {INDEX_NAME[d.symbol] ?? d.symbol}: <span className="font-mono font-semibold text-fg tabular-nums">{fmtPrice(d.close)}</span>
      {d.change_pct != null && (
        <> <span className={cx("font-mono font-semibold tabular-nums", signColor(d.change_pct))}>{d.change_pct > 0 ? "▲ " : d.change_pct < 0 ? "▼ " : ""}{fmtPct2(d.change_pct)}</span></>
      )}
    </span>
  );
}

function QuickLink({ href, primary, icon, children }: { href: string; primary?: boolean; icon?: ReactNode; children: ReactNode }) {
  return (
    <Link
      href={href}
      className={cx(
        "inline-flex h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold whitespace-nowrap transition-colors duration-150",
        primary ? "bg-pos text-on-pos shadow-lg shadow-pos/20 hover:bg-pos-hover" : "border border-pos/40 bg-pos/10 text-pos hover:bg-pos/20",
      )}
    >
      {icon}
      {children}
    </Link>
  );
}

function TodayHeader({ data }: { data: TodayData }) {
  const name = greetName(data.username);
  const now = new Date();
  return (
    <header className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-4">
      <div className="flex min-w-0 flex-col gap-1.5">
        <h1 className="m-0 min-w-0 truncate text-2xl font-bold sm:text-[28px]" title={name ?? undefined}>
          {greeting(vnHour(now))}{name && <>, <span className="text-pos">{name}</span></>}
          <span aria-hidden="true"> 👋</span>
        </h1>
        <p className="m-0 flex flex-wrap items-center gap-x-2 text-sm text-fg-2">
          <span>{fmtWeekdayDate(vnToday(now))}</span>
          <span aria-hidden="true" className="text-faint">•</span>
          <span className="font-mono tabular-nums">{vnClock(now)} <span className="font-sans text-muted">(GMT+7)</span></span>
          <span aria-hidden="true" className="text-faint">•</span>
          {marketInline(data.market)}
        </p>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
        <StatusPill />
        {/* Hai nút luôn đi cùng hàng; điện thoại chia đôi bề ngang */}
        <div className="grid grid-cols-2 gap-2 sm:flex sm:gap-3">
          <QuickLink href={PAPER_BOARD_HREF} icon={<ChartNoAxesCombined aria-hidden="true" className="size-4" />}>Bảng giá</QuickLink>
          <QuickLink href={PAPER_HREF} primary>Đặt lệnh</QuickLink>
        </div>
      </div>
    </header>
  );
}

// ── Cột trái ──────────────────────────────────────────────────────────────────

function MarketBlock({ s }: { s: Section<MarketOverview> }) {
  const link = <MoreLink href={MARKET_HREF}>Thị trường</MoreLink>;
  const icon = <ChartLine aria-hidden="true" className={ICON} />;
  if (!s.ok) return <Panel id="today-market" title="Thị trường" icon={icon} link={link}><Failed message={s.error} code={s.code} /></Panel>;
  const d = s.data;
  const t = d.trend.kind ? TREND[d.trend.kind] : null;
  const name = INDEX_NAME[d.symbol] ?? d.symbol;
  const summary = (
    <>
      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className="font-mono text-4xl font-bold tracking-tight tabular-nums sm:text-[44px] sm:leading-none">{fmtPrice(d.close)}</span>
          {d.change != null && (
            <span className={cx("font-mono text-base font-semibold whitespace-nowrap tabular-nums", signColor(d.change))}>
              {d.change > 0 ? "▲ +" : d.change < 0 ? "▼ " : ""}{fmtPrice(d.change)} ({fmtPct2(d.change_pct)})
            </span>
          )}
        </div>
        <span className="text-xs text-muted">Đóng cửa phiên {fmtDate(d.as_of)}</span>
      </div>
      {t ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <span className={cx("inline-flex h-7 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold", t.chip)}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <polyline points={t.points} />
            </svg>
            {t.label}
          </span>
          <span className="text-xs text-muted">từ {fmtDate(d.trend.since)} · {fmtInt(d.trend.sessions)} phiên</span>
        </div>
      ) : (
        <Empty>Chưa đủ dữ liệu để xác định xu hướng.</Empty>
      )}
    </>
  );
  const fallback = d.bars.slice(-SPARK_BARS).map((b) => ({ t: b.t, c: b.c }));
  return (
    <Panel id="today-market" title={`Thị trường · ${name}`} icon={icon} link={link}>
      <TodayMarketLive summary={summary} fallback={fallback} />
    </Panel>
  );
}

function Kpi({ label, children, tone }: { label: string; children: ReactNode; tone?: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <dt className="text-[13px] text-fg-2">{label}</dt>
      <dd className={cx("m-0 font-mono text-lg font-bold whitespace-nowrap tabular-nums", tone)}>{children}</dd>
    </div>
  );
}

/** Hình minh họa cột tăng dần ở góc thẻ Tài sản, chỉ để trang trí (không phải số liệu). */
function GrowthArt() {
  const bars = [18, 30, 44, 60, 78];
  return (
    <svg viewBox="0 0 150 90" aria-hidden="true" className="pointer-events-none hidden h-20 w-36 shrink-0 text-pos opacity-80 2xl:block">
      <defs>
        <linearGradient id="today-growth" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor="currentColor" stopOpacity="0.9" />
          <stop offset="100%" stopColor="currentColor" stopOpacity="0.1" />
        </linearGradient>
      </defs>
      <path d="M0 82 C 25 70, 40 84, 62 66 S 100 52, 150 20" fill="none" stroke="currentColor" strokeOpacity="0.45" strokeWidth="2" />
      {bars.map((h, i) => <rect key={h} x={46 + i * 21} y={88 - h} width="14" height={h} rx="2" fill="url(#today-growth)" />)}
    </svg>
  );
}

function PositionRow({ p }: { p: PaperPosition }) {
  return (
    <li className="border-t border-line first:border-t-0">
      <Link href={paperOrderHref(p.symbol)} aria-label={`Mở Đặt lệnh với ${p.symbol}`}
        className="-mx-2 grid min-h-11 grid-cols-[minmax(3.5rem,auto)_1fr_auto] items-center gap-x-3 rounded-md px-2 hover:bg-raised">
        <span className="font-mono font-semibold">{p.symbol}</span>
        <span className="text-xs text-muted tabular-nums">{fmtInt(p.quantity)} cp</span>
        <span className="flex items-baseline justify-end gap-3 text-right font-mono text-[13px] tabular-nums">
          <span className={p.price_state ? PRICE_STATE_CLS[p.price_state] : undefined}>{fmtBoardPrice(p.price)}</span>
          <span className={cx("min-w-[9.5rem] whitespace-nowrap", pnlTone(p.day_pnl_vnd))}>{fmtPnl(p.day_pnl_vnd, p.day_pnl_pct)}</span>
        </span>
      </Link>
    </li>
  );
}

function PaperBlock({ s }: { s: Section<PaperOverview> }) {
  const title = "Tài sản & danh mục của bạn";
  const icon = <Wallet aria-hidden="true" className={ICON} />;
  const link = <MoreLink href={PAPER_BOARD_HREF}>Đầu tư giả lập</MoreLink>;
  if (!s.ok) return <Panel id="today-paper" title={title} icon={icon} link={link}><Failed message={s.error} code={s.code} /></Panel>;
  const d = s.data;
  const held = d.positions.filter((p) => p.quantity > 0);
  const shown = held.slice(0, MAX_POSITIONS);
  return (
    <Panel id="today-paper" title={title} icon={icon} link={link}>
      <div className="flex items-end gap-4">
        <dl className="m-0 grid min-w-0 flex-1 grid-cols-[repeat(auto-fit,minmax(13.5rem,1fr))] gap-x-6 gap-y-3">
          <Kpi label="Tài sản hiện tại (NAV)">{fmtMoney(d.total)}</Kpi>
          <Kpi label="Lãi/lỗ trong phiên" tone={pnlTone(d.day_pnl_vnd)}>{fmtPnl(d.day_pnl_vnd, d.day_pnl_pct)}</Kpi>
          <Kpi label="Tiền khả dụng">{fmtMoney(d.available_cash)}</Kpi>
        </dl>
        <GrowthArt />
      </div>
      <div className="flex flex-col gap-1 border-t border-line pt-3">
        <SubHead aside={held.length > 0 ? `Giá · lãi/lỗ trong phiên${d.day_session ? ` ${fmtDate(d.day_session)}` : ""}` : undefined}>
          Đang giữ{held.length > 0 && <> · <span className="font-mono">{fmtInt(held.length)}</span> mã</>}
        </SubHead>
        {held.length === 0 ? (
          <Empty>Chưa giữ mã nào. Mở <Link href={PAPER_HREF} className="font-medium text-cta hover:underline">Đặt lệnh</Link> để mua bằng tiền ảo.</Empty>
        ) : (
          <ul className="m-0 flex list-none flex-col p-0">
            {shown.map((p) => <PositionRow key={p.symbol} p={p} />)}
            {held.length > shown.length && (
              <li className="border-t border-line pt-1"><MoreLink href={PAPER_HREF}>Xem thêm {fmtInt(held.length - shown.length)} mã</MoreLink></li>
            )}
          </ul>
        )}
      </div>
    </Panel>
  );
}

function RuleLines({ row }: { row: HoldingRow }) {
  const lines: { key: string; text: string; tone: string }[] = [];
  for (const side of ["loss", "profit"] as const) {
    const g = row.exit[side];
    if (g.ready) {
      for (const r of readyRules(row, side)) lines.push({ key: `r${r.key}`, text: ruleDetail(r), tone: side === "loss" ? "text-neg" : "text-pos" });
    } else if (g.near) {
      for (const r of nearRules(row, side)) lines.push({ key: `n${r.key}`, text: nearDetail(r), tone: "text-event" });
    }
  }
  return (
    <ul className="m-0 flex list-none flex-col gap-1 p-0 text-[13px] text-fg-2">
      {lines.map((l) => (
        <li key={l.key} className="flex gap-2">
          <span aria-hidden="true" className={cx("mt-[7px] size-1.5 flex-none rounded-full bg-current", l.tone)} />
          <span className="min-w-0">{l.text}</span>
        </li>
      ))}
    </ul>
  );
}

/** Nhãn quy tắc của mã giả lập: đạt thì Chốt lỗ / Chốt lãi, chưa đạt mà gần thì Gần đạt. */
function PaperExitPills({ p }: { p: PaperPosition }) {
  const pills: { key: string; text: string; cls: string }[] = [];
  if (p.exit.loss.ready) pills.push({ key: "l", text: "Chốt lỗ", cls: "bg-neg-soft text-neg" });
  if (p.exit.profit.ready) pills.push({ key: "p", text: "Chốt lãi", cls: "bg-pos-soft text-pos" });
  if (!pills.length && (p.exit.loss.near || p.exit.profit.near)) pills.push({ key: "n", text: "Gần đạt", cls: "bg-event-soft text-event" });
  return <>{pills.map((x) => <span key={x.key} className={cx("inline-flex h-6 items-center rounded-full px-2.5 text-xs font-semibold", x.cls)}>{x.text}</span>)}</>;
}

function SetupLink({ href, symbol }: { href: string; symbol: string }) {
  return (
    <Link href={href} aria-label={`Thiết lập quy tắc bán cho ${symbol}`}
      className="inline-flex h-11 items-center rounded-lg border border-line-strong px-3 text-[13px] font-semibold whitespace-nowrap text-fg hover:border-pos hover:text-pos sm:h-9">
      + Thiết lập
    </Link>
  );
}

function MissingRow({ symbol, href }: { symbol: string; href: string }) {
  return (
    <li className="flex min-h-11 items-center justify-between gap-3 border-t border-line first:border-t-0">
      <span className="flex min-w-0 items-center gap-2">
        <span className="font-mono font-semibold">{symbol}</span>
        <span className="text-xs text-muted">Chưa có quy tắc chốt lỗ, chốt lãi</span>
      </span>
      <SetupLink href={href} symbol={symbol} />
    </li>
  );
}

/** Một nguồn vị thế trong thẻ Quy tắc bán: tiêu đề có link sang trang của nguồn, mỗi mã một dòng. */
function SourceSection({ id, title, href, linkText, count, quiet, children }: {
  id: string; title: string; href: string; linkText: string; count: number;
  /** Số mã đã có quy tắc mà chưa đạt hay gần đạt (không liệt kê) */
  quiet: number; children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-1 border-t border-line pt-3 first:border-t-0 first:pt-0">
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <h3 id={id} className="m-0 text-[13px] font-semibold text-fg-2">
          {title} <span className="font-normal text-muted">· <span className="font-mono">{fmtInt(count)}</span> mã đang giữ</span>
        </h3>
        <MoreLink href={href}>{linkText}</MoreLink>
      </div>
      {children}
      {quiet > 0 && <p className="m-0 text-xs text-muted"><span className="font-mono">{fmtInt(quiet)}</span> mã khác đã có quy tắc, chưa đạt hay gần đạt.</p>}
    </section>
  );
}

/** Vị thế tách theo nguồn: Danh mục thật (Nắm giữ) và Đầu tư giả lập. Mỗi mã chỉ một dòng trong nguồn của nó: đạt / gần đạt
 *  quy tắc, hoặc chưa có quy tắc kèm nút + Thiết lập. Nguồn không giữ mã nào thì không hiện. */
function RulesBlock({ portfolio, paper }: { portfolio: Section<Portfolio>; paper: Section<PaperOverview> }) {
  const title = "Quy tắc bán & bảo vệ vị thế";
  const icon = <ShieldCheck aria-hidden="true" className={ICON} />;
  if (!portfolio.ok && !paper.ok) {
    return <Panel id="today-rules" title={title} icon={icon} grow><Failed message={portfolio.error} code={portfolio.code} /></Panel>;
  }
  const holdings = portfolio.ok ? portfolio.data.rows : [];
  const okHoldings = holdings.filter((r) => !r.error);
  const attention = attentionRows(holdings);
  const holdMissing = okHoldings.filter((r) => r.rules.length === 0);
  const holdQuiet = okHoldings.length - holdMissing.length - attention.filter((r) => !r.error).length;
  const failed = holdings.filter((r) => r.error);

  const positions = paper.ok ? paper.data.positions.filter((p) => p.quantity > 0) : [];
  const paperAttention = positions.filter((p) => p.rule_count > 0 && (p.exit.loss.ready || p.exit.profit.ready || p.exit.loss.near || p.exit.profit.near));
  const paperMissing = positions.filter((p) => p.rule_count === 0);
  const paperQuiet = positions.length - paperMissing.length - paperAttention.length;

  const none = !holdings.length && !positions.length;
  return (
    <Panel id="today-rules" title={title} icon={icon} grow>
      {none && <Empty>Chưa giữ mã nào ở Danh mục thật hay Đầu tư giả lập. Quy tắc bán đặt cho mã đang giữ sẽ được theo dõi ở đây.</Empty>}
      {holdings.length > 0 && (
        <SourceSection id="today-rules-real" title="Danh mục thật (Nắm giữ)" href={PORTFOLIO_HREF} linkText="Nắm giữ" count={holdings.length} quiet={holdQuiet}>
          {(attention.length > 0 || holdMissing.length > 0) && (
            <ul className="m-0 flex list-none flex-col p-0">
              {attention.map((r) => {
                const fresh = (r.exit.loss.ready && r.exit.loss.fresh) || (r.exit.profit.ready && r.exit.profit.fresh);
                return (
                  <li key={r.symbol} className="flex flex-col gap-1 border-t border-line pb-2 first:border-t-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <SymbolLink symbol={r.symbol} />
                      <RuleBadges row={r} />
                      {fresh && <span className="text-xs font-semibold text-fg">vừa đủ ở phiên cuối</span>}
                    </div>
                    <RuleLines row={r} />
                  </li>
                );
              })}
              {holdMissing.map((r) => <MissingRow key={r.symbol} symbol={r.symbol} href={PORTFOLIO_HREF} />)}
            </ul>
          )}
          {!attention.length && !holdMissing.length && holdQuiet === 0 && failed.length === 0 && <Empty>Chưa mã nào đạt hoặc gần đạt quy tắc bán.</Empty>}
          {failed.length > 0 && <p className="m-0 text-[13px] text-event">Không tải được dữ liệu của {failed.map((r) => r.symbol).join(", ")}.</p>}
        </SourceSection>
      )}
      {positions.length > 0 && (
        <SourceSection id="today-rules-paper" title="Đầu tư giả lập" href={PAPER_HREF} linkText="Đặt lệnh" count={positions.length} quiet={paperQuiet}>
          {(paperAttention.length > 0 || paperMissing.length > 0) && (
            <ul className="m-0 flex list-none flex-col p-0">
              {paperAttention.map((p) => (
                <li key={p.symbol} className="flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-line first:border-t-0">
                  <SymbolLink symbol={p.symbol} href={paperOrderHref(p.symbol)} />
                  <PaperExitPills p={p} />
                </li>
              ))}
              {paperMissing.map((p) => <MissingRow key={p.symbol} symbol={p.symbol} href={paperRuleHref(p.symbol)} />)}
            </ul>
          )}
        </SourceSection>
      )}
      {!portfolio.ok && portfolio.code !== PLAN_REQUIRED && <p className="m-0 text-[13px] text-event">Không tải được Danh mục thật: {portfolio.error}</p>}
      {!paper.ok && <p className="m-0 text-[13px] text-event">Không tải được Đầu tư giả lập: {paper.error}</p>}
      <p className="m-0 mt-auto text-xs text-faint">Quy tắc do bạn đặt; hệ thống chỉ báo đạt hay chưa, quyết định bán thuộc về bạn.</p>
    </Panel>
  );
}

// ── Cột phải ──────────────────────────────────────────────────────────────────

/** Đổi giai đoạn, đổi pha xếp trước cắt mức giá: thay đổi theo Wyckoff nổi bật hơn. */
const wyckoffFirst = (cs: HoldingChange[]) => [...cs].sort((a, b) => Number(a.kind === "level") - Number(b.kind === "level"));

/** Một dòng tổng quan có icon tròn ở đầu thẻ Biến động: tiêu đề, mô tả và con số bên phải. */
function StatRow({ icon, title, detail, value, href }: { icon: ReactNode; title: string; detail: ReactNode; value?: ReactNode; href: string }) {
  return (
    <li>
      <Link href={href} className="-mx-2 flex min-h-14 items-center gap-3 rounded-xl px-2 py-1.5 transition-colors hover:bg-raised/60">
        <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-xl bg-pos/10 text-pos">{icon}</span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-sm font-semibold text-fg">{title}</span>
          <span className="truncate text-[13px] text-fg-2">{detail}</span>
        </span>
        {value}
      </Link>
    </li>
  );
}

function ChangesBlock({ portfolio, watchlist }: { portfolio: Section<Portfolio>; watchlist: Section<Watchlist> }) {
  const title = "Biến động danh mục & theo dõi";
  const icon = <Users aria-hidden="true" className={ICON} />;
  const link = <MoreLink href={WATCHLIST_HREF}>Theo dõi</MoreLink>;
  if (!portfolio.ok && !watchlist.ok) return <Panel id="today-changes" title={title} icon={icon} link={link}><Failed message={portfolio.error} code={portfolio.code} /></Panel>;
  const held = portfolio.ok ? changedRows(portfolio.data.rows).map((r) => ({ symbol: r.symbol, source: "Nắm giữ", changes: r.changes! })) : [];
  const heldSet = new Set(held.map((r) => r.symbol));
  const watched = watchlist.ok
    ? watchlist.data.rows.filter((r) => r.changes && r.changes.length > 0 && !heldSet.has(r.symbol)).map((r) => ({ symbol: r.symbol, source: "Theo dõi", changes: r.changes! }))
    : [];
  // Mã có đổi giai đoạn hoặc pha lên trước
  const rows = [...held, ...watched]
    .map((r) => ({ ...r, changes: wyckoffFirst(r.changes) }))
    .sort((a, b) => Number(a.changes[0].kind === "level") - Number(b.changes[0].kind === "level"));
  const shown = rows.slice(0, MAX_CHANGES);
  const movers = watchlist.ok ? topMovers(watchlist.data.rows, MAX_MOVERS) : [];
  const asOf = (portfolio.ok && portfolio.data.as_of) || (watchlist.ok && watchlist.data.as_of) || null;
  const nothingTracked = (!portfolio.ok || !portfolio.data.rows.length) && (!watchlist.ok || !watchlist.data.rows.length);
  const sum = portfolio.ok ? portfolio.data.summary : null;
  const watchCount = watchlist.ok ? watchlist.data.rows.length : 0;
  return (
    <Panel id="today-changes" title={title} icon={icon} link={link}>
      <ul className="m-0 flex list-none flex-col gap-1 p-0">
        {portfolio.ok ? (
          <StatRow href={PORTFOLIO_HREF} icon={<ChartLine className="size-5" />} title="Thống kê danh mục"
            detail={sum && sum.count > 0 ? <>Nắm giữ <span className="font-mono">{fmtInt(sum.count)}</span> mã, giá trị <span className="font-mono">{fmtMillion(sum.value)}</span></> : "Chưa có mã ở Nắm giữ"}
            value={sum && sum.count > 0 && (
              <span className="flex flex-col items-end font-mono tabular-nums">
                <span className={cx("text-base font-bold", signColor(sum.day_pct))}>{fmtPct2(sum.day_pct)}</span>
                <span className="font-sans text-[11px] text-muted">phiên cuối</span>
              </span>
            )} />
        ) : portfolio.code === PLAN_REQUIRED ? null : (
          <li className="text-[13px] text-event">Không tải được Nắm giữ: {portfolio.error}</li>
        )}
        {watchlist.ok && (
          <StatRow href={WATCHLIST_HREF} icon={<Eye className="size-5" />} title="Danh sách theo dõi"
            detail={watchCount > 0 ? <><span className="font-mono">{fmtInt(watchCount)}</span> mã{asOf && <> · phiên {fmtDate(asOf)} so với phiên trước</>}</> : "Chưa theo dõi mã nào"}
            value={rows.length > 0 && (
              <span className="flex flex-col items-end font-mono tabular-nums">
                <span className="text-base font-bold text-event">{fmtInt(rows.length)}</span>
                <span className="font-sans text-[11px] text-muted">mã thay đổi</span>
              </span>
            )} />
        )}
      </ul>
      {!portfolio.ok && portfolio.code === PLAN_REQUIRED && <PlanNotice message={portfolio.error} />}
      <div className="flex flex-col gap-1 border-t border-line pt-3">
        <SubHead aside={rows.length > shown.length ? `+${fmtInt(rows.length - shown.length)} mã khác` : undefined}>Thay đổi pha, giai đoạn Wyckoff</SubHead>
        {nothingTracked ? (
          <Empty>Chưa có mã ở Nắm giữ hay danh sách theo dõi. Bấm Theo dõi ở trang cổ phiếu để thêm mã.</Empty>
        ) : !shown.length ? (
          <Empty>Ở phiên cuối, không mã nào đổi giai đoạn, đổi pha hoặc cắt qua một mức giá.</Empty>
        ) : (
          <ul className="m-0 flex list-none flex-col p-0">
            {shown.map((r) => (
              <li key={r.symbol} className="flex flex-col gap-0.5 border-t border-line pb-1.5 first:border-t-0 sm:flex-row sm:items-baseline sm:gap-3">
                <span className="flex flex-none items-center gap-2 sm:w-32"><SymbolLink symbol={r.symbol} /><SourceTag>{r.source}</SourceTag></span>
                <ul className="m-0 flex min-w-0 list-none flex-col gap-0.5 p-0 text-[13px] text-fg-2">
                  {r.changes.map((c, i) => <li key={i}>{changeText(c)}</li>)}
                </ul>
              </li>
            ))}
          </ul>
        )}
      </div>
      {watchlist.ok && movers.length > 0 && (
        <div className="flex flex-col gap-1 border-t border-line pt-3">
          <SubHead aside="Giá · % phiên cuối">Biến động giá trong danh sách theo dõi</SubHead>
          <ul className="m-0 flex list-none flex-col p-0">
            {movers.map((r) => (
              <li key={r.symbol} className="grid grid-cols-[4.5rem_1fr_auto] items-center gap-x-3 border-t border-line first:border-t-0">
                <SymbolLink symbol={r.symbol} />
                <span className="min-w-0 truncate text-xs text-muted" title={`${r.stage} · Pha ${r.phase}`}>{r.stage} · Pha {r.phase}</span>
                <span className="flex items-baseline gap-3 font-mono text-[13px] tabular-nums">
                  <span>{fmtPrice(r.price)}</span>
                  <span className={cx("min-w-16 text-right font-semibold", signColor(r.day_pct))}>{fmtPct2(r.day_pct)}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {!watchlist.ok && <Failed message={watchlist.error} code={watchlist.code} />}
    </Panel>
  );
}

/** Một dòng của bảng nhóm: nhóm giai đoạn (không có link) hoặc bộ lọc đã lưu (mở trang Lọc cổ phiếu với bộ lọc đó). */
interface FilterLine { key: string; label: string; kind: string; href: string | null; total: number; fresh: ScanRow[] }

/** Chip mã mới, mỗi mã một lần; nhãn nhỏ là nhóm đầu tiên mã vừa vào (+N khi vào nhiều nhóm), đủ tên ở tooltip. */
function Chips({ items }: { items: { row: ScanRow; labels: string[] }[] }) {
  const shown = items.slice(0, MAX_CHIPS);
  return (
    <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
      {shown.map(({ row: r, labels }) => (
        <li key={r.symbol}>
          <Link
            href={symbolHref(r.symbol)}
            title={`${r.stage}${r.phase_title ? ` · ${r.phase_title}` : ""} · mới vào: ${labels.join(", ")}`}
            className="inline-flex h-10 items-center gap-1.5 rounded-full border border-line-strong bg-sunken/60 px-3 text-[13px] hover:border-pos hover:text-pos sm:h-8"
          >
            <span className="font-mono font-semibold">{r.symbol}</span>
            <span className="max-w-32 truncate text-[11px] text-muted">{labels[0]}{labels.length > 1 && ` +${fmtInt(labels.length - 1)}`}</span>
          </Link>
        </li>
      ))}
      {items.length > shown.length && <li className="inline-flex h-10 items-center px-1 text-[13px] text-muted sm:h-8">+{fmtInt(items.length - shown.length)} mã</li>}
    </ul>
  );
}

function FiltersBlock({ s, priceAsOf }: { s: TodayData["scan"]; priceAsOf: string | null }) {
  const title = "Mã mới khớp bộ lọc Wyckoff";
  const icon = <Funnel aria-hidden="true" className={ICON} />;
  const link = <MoreLink href={SCREENER_HREF}>Lọc cổ phiếu</MoreLink>;
  if (!s.ok) return <Panel id="today-filters" title={title} icon={icon} link={link}><Failed message={s.error} code={s.code} /></Panel>;
  const { latest, previous, saved } = s.data;
  if (!latest.as_of) {
    return <Panel id="today-filters" title={title} icon={icon} link={link}><Empty>Chưa có lượt quét nào. Bấm Quét lại ở trang Lọc cổ phiếu.</Empty></Panel>;
  }
  const stale = priceAsOf != null && latest.as_of < priceAsOf;
  // Một danh sách thống nhất: nhóm giai đoạn Wyckoff rồi bộ lọc đã lưu; mã mới gộp một lần ở dưới
  const lists: FilterLine[] = [
    ...stageEntries(latest.rows, previous?.rows ?? null).map((g) => ({ key: `g-${g.key}`, label: g.label, kind: "Giai đoạn", href: null, total: g.total, fresh: g.rows })),
    ...filterDiffs(latest.rows, previous?.rows ?? null, saved).map((d) => ({ key: `f-${d.id}`, label: d.name, kind: "Bộ lọc", href: screenerFilterHref(d.id), total: d.total, fresh: d.fresh })),
  ];
  const fresh = mergeFresh(lists.map((l) => ({ label: l.label, rows: l.fresh })));
  return (
    <Panel id="today-filters" title={title} icon={icon} link={link}>
      <p className="m-0 -mt-1 text-[13px] text-muted">
        Quét phiên {fmtDate(latest.as_of)}
        {previous?.as_of ? ` so với phiên quét ${fmtDate(previous.as_of)}` : " · chưa có phiên quét trước để so"}
      </p>
      {stale && (
        <p role="status" className="m-0 text-[13px] text-event">
          Lượt quét cũ hơn dữ liệu giá (phiên {fmtDate(priceAsOf)}). Quét lại ở trang Lọc cổ phiếu để cập nhật.
        </p>
      )}
      <table className="w-full border-collapse text-[13px]">
        <caption className="sr-only">Số mã theo nhóm giai đoạn Wyckoff và bộ lọc đã lưu</caption>
        <thead>
          <tr className="text-left text-xs text-muted">
            <th scope="col" className="pb-1 font-medium">Nhóm</th>
            <th scope="col" className="pb-1 text-right font-medium">Số mã</th>
            {previous && <th scope="col" className="pb-1 pl-4 text-right font-medium">Mới vào</th>}
          </tr>
        </thead>
        <tbody>
          {lists.map((l) => (
            <tr key={l.key} className="border-t border-line">
              <th scope="row" className="py-1 text-left font-normal">
                <span className="flex min-h-9 flex-wrap items-center gap-x-2">
                  {l.href ? <Link href={l.href} className="font-semibold hover:text-pos">{l.label}</Link> : <span className="font-semibold">{l.label}</span>}
                  <SourceTag>{l.kind}</SourceTag>
                </span>
              </th>
              <td className="py-1 text-right font-mono tabular-nums">{fmtInt(l.total)}</td>
              {previous && <td className={cx("py-1 pl-4 text-right font-mono tabular-nums", l.fresh.length ? "text-pos" : "text-muted")}>{l.fresh.length ? `+${fmtInt(l.fresh.length)}` : "0"}</td>}
            </tr>
          ))}
        </tbody>
      </table>
      {previous && (
        <div className="flex flex-col gap-1.5 border-t border-line pt-3">
          <SubHead aside={fresh.length ? `${fmtInt(fresh.length)} mã` : undefined}>Mã mới vào so với phiên quét trước</SubHead>
          {fresh.length ? <Chips items={fresh} /> : <Empty>Không có mã mới vào nhóm hay bộ lọc nào.</Empty>}
        </div>
      )}
      {!saved.length && <p className="m-0 text-xs text-muted">Chưa lưu bộ lọc nào. Lưu bộ lọc ở trang <Link href={SCREENER_HREF} className="text-pos hover:text-pos-hover">Lọc cổ phiếu</Link> để thêm vào danh sách.</p>}
      <p className="m-0 text-xs text-faint">Nhóm theo giai đoạn engine xác định; danh sách chỉ mô tả trạng thái, không xếp hạng hay khuyến nghị.</p>
    </Panel>
  );
}

/** Giải nên hiện: đang tham gia và đang diễn ra, rồi sắp mở, rồi đang diễn ra mà chưa tham gia. */
function pickContest(cs: ContestOverviewItem[]): ContestOverviewItem | null {
  return cs.find((c) => c.joined && !c.left && c.status === "running")
    ?? cs.find((c) => c.status === "upcoming")
    ?? cs.find((c) => c.status === "running")
    ?? null;
}

/** Huy hiệu tròn có quầng sáng cho minh họa thẻ (cúp giải đấu, mũ tốt nghiệp); chỉ để trang trí. */
function Emblem({ children, tone }: { children: ReactNode; tone: string }) {
  return (
    <span aria-hidden="true" className={cx("relative grid size-20 shrink-0 place-items-center rounded-2xl border border-current/25 bg-current/10 sm:size-24", tone)}>
      <span className="absolute inset-2 rounded-full bg-current/20 blur-xl" />
      <span className="relative">{children}</span>
    </span>
  );
}

function ContestPanel({ s }: { s: Section<ContestsOverview> }) {
  if (!s.ok) return <Failed message={s.error} code={s.code} />;
  const c = pickContest(s.data.contests);
  const today = vnToday();
  let body: ReactNode;
  if (!c) {
    body = <Empty>Chưa có giải đang diễn ra hoặc sắp mở.</Empty>;
  } else if (c.status === "upcoming") {
    const days = daysBetween(today, c.start_day);
    body = (
      <>
        <p className="m-0 text-base font-semibold">{c.name}</p>
        <p className="m-0 text-[13px] text-fg-2">
          {days > 0 ? <>Bắt đầu sau <span className="font-mono font-semibold text-fg">{fmtInt(days)}</span> ngày ({fmtDate(c.start_day)})</> : <>Bắt đầu {fmtDate(c.start_day)}</>}
          {" · "}{fmtInt(c.entrants)} người đã ghi danh{c.registration_open ? " · đang mở đăng ký" : ""}
        </p>
      </>
    );
  } else {
    const me = c.joined && !c.left ? c.me : null;
    body = (
      <>
        <p className="m-0 text-base font-semibold">{c.name}</p>
        {me ? (
          <dl className="m-0 grid grid-cols-3 gap-x-4">
            <div className="flex min-w-0 flex-col gap-0.5">
              <dt className="text-xs text-muted">{me.rank_frozen ? "Thứ hạng (đóng băng)" : "Thứ hạng"}</dt>
              <dd className="m-0 font-mono text-[15px] font-semibold tabular-nums">{me.rank != null ? `${fmtInt(me.rank)}/${fmtInt(me.entrants)}` : "—"}</dd>
            </div>
            <div className="flex min-w-0 flex-col gap-0.5">
              <dt className="text-xs text-muted">ROI</dt>
              <dd className={cx("m-0 font-mono text-[15px] font-semibold tabular-nums", signColor(me.roi_pct))}>{fmtPct2(me.roi_pct)}</dd>
            </div>
            <div className="flex min-w-0 flex-col gap-0.5">
              <dt className="text-xs text-muted">Phiên</dt>
              <dd className="m-0 font-mono text-[15px] font-semibold tabular-nums">{fmtInt(c.sessions_done)}/{fmtInt(c.sessions)}</dd>
            </div>
          </dl>
        ) : (
          <p className="m-0 text-[13px] text-fg-2">Đang diễn ra · {fmtInt(c.entrants)} người · phiên {fmtInt(c.sessions_done)}/{fmtInt(c.sessions)}, kết thúc {fmtDate(c.end_day)}</p>
        )}
        {c.warning && !c.warning.reachable && (
          <p className="m-0 text-[13px] text-event">Chưa đủ {fmtInt(c.warning.required)} phiên có lệnh khớp để nhận giải.</p>
        )}
      </>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-4">
      <Emblem tone="text-medal-gold"><Trophy className="size-10 sm:size-12" strokeWidth={1.6} /></Emblem>
      <div className="flex min-w-0 flex-1 basis-48 flex-col gap-1.5">{body}</div>
      <ActionLink href={c ? contestHref(c.code) : CONTESTS_HREF}>Vào giải đấu</ActionLink>
    </div>
  );
}

/** Tab Khóa học: các khóa theo lộ trình (cơ bản trước), mỗi khóa một dòng có số bài. */
function CourseList({ courses }: { courses: CourseSummary[] }) {
  if (!courses.length) return <Empty>Chưa có khóa học nào.</Empty>;
  return (
    <ul className="m-0 flex list-none flex-col p-0">
      {courses.map((c) => (
        <li key={c.id} className="border-t border-line first:border-t-0">
          <Link href={courseHref(c.id)} className="-mx-2 flex min-h-12 items-center justify-between gap-3 rounded-lg px-2 hover:bg-raised/60">
            <span className="flex min-w-0 items-center gap-3">
              <GraduationCap aria-hidden="true" className="size-5 shrink-0 text-pos" />
              <span className="min-w-0 truncate text-sm font-semibold">{c.title}</span>
              <SourceTag>{c.level === "basic" ? "Cơ bản" : "Chuyên sâu"}</SourceTag>
            </span>
            <span className="shrink-0 text-xs text-muted"><span className="font-mono">{fmtInt(c.total_lessons)}</span> bài</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function ContestCourseBlock({ contests, course }: { contests: Section<ContestsOverview>; course: TodayData["course"] }) {
  const showContest = !contests.ok || contests.data.menu;
  const courses = course.ok && course.data ? course.data.courses : null;
  if (!showContest && !courses) return null;
  const tabs = [
    ...(showContest ? [{ id: "contest", label: "Giải đấu", content: <ContestPanel s={contests} /> }] : []),
    ...(courses ? [{ id: "course", label: "Khóa học", content: <CourseList courses={courses} /> }] : []),
  ];
  return (
    <Panel id="today-learn" title={showContest ? "Giải đấu & khóa học" : "Khóa học"} icon={<Trophy aria-hidden="true" className={ICON} />}>
      <TodayTabs label="Giải đấu và khóa học" tabs={tabs} />
    </Panel>
  );
}

function CourseProgressBlock({ s }: { s: TodayData["course"] }) {
  if (s.ok && !s.data) return null;
  if (!s.ok) {
    return (
      <Panel id="today-course" title="Khóa học" icon={<GraduationCap aria-hidden="true" className={ICON} />} grow>
        <Failed message={s.error} code={s.code} />
      </Panel>
    );
  }
  const { outline, progress } = s.data!;
  const lessons = outline.chapters.flatMap((ch) => ch.parts.flatMap((p) => p.lessons.map((l) => ({ ...l, chapter: ch.number, locked: ch.locked }))));
  const done = new Set(progress.done);
  const total = outline.total_lessons || lessons.length;
  const doneCount = lessons.filter((l) => done.has(l.id)).length;
  // Bài dang dở: bài mở gần nhất nếu chưa xong; xong rồi thì bài chưa xong kế tiếp
  const lastIdx = progress.last ? lessons.findIndex((l) => l.id === progress.last!.id) : -1;
  const resume = lastIdx >= 0 && !done.has(lessons[lastIdx].id)
    ? { lesson: lessons[lastIdx], slide: progress.last!.slide }
    : (() => {
      const next = lessons.slice(Math.max(lastIdx, 0)).find((l) => !done.has(l.id) && !l.locked);
      return next ? { lesson: next, slide: 0 } : null;
    })();
  const pct = total ? Math.round((doneCount / total) * 100) : 0;
  return (
    <section aria-labelledby="today-course"
      className="relative isolate flex min-w-0 flex-col gap-3 overflow-hidden rounded-2xl border border-line bg-linear-to-br from-surface to-sunken p-4 shadow-xl shadow-black/15 sm:p-5 wide:flex-1">
      <span aria-hidden="true" className="pointer-events-none absolute -right-16 -bottom-24 -z-10 size-64 rounded-full bg-pos/10 blur-3xl" />
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 id="today-course" className="m-0 text-base font-bold">{outline.title}</h2>
        <span className="text-xs text-muted tabular-nums">{fmtInt(doneCount)}/{fmtInt(total)} bài · {fmtInt(pct)}%</span>
      </div>
      <div className="flex items-center gap-4">
        <div className="flex min-w-0 flex-1 flex-col gap-2.5">
          {resume ? (
            <>
              <p className="m-0 min-w-0 truncate text-sm" title={resume.lesson.title}>
                {resume.lesson.number && <span className="font-mono text-muted">{resume.lesson.number} • </span>}
                {resume.lesson.title}
              </p>
              {/* Tiến độ cả khóa, như trang Danh sách khóa học */}
              <div role="progressbar" aria-label={`Tiến độ ${outline.title}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}
                className="h-2 min-w-0 overflow-hidden rounded-full bg-raised">
                <div className="h-full rounded-full bg-linear-to-r from-pos-dim to-pos" style={{ width: `${pct}%` }} />
              </div>
              <div><ActionLink href={lessonHref(outline.id, resume.lesson.id)}>{progress.last ? "Học tiếp" : "Bắt đầu học"}</ActionLink></div>
            </>
          ) : (
            <>
              <Empty>{doneCount >= total && total > 0 ? "Đã học hết các bài mở với gói hiện tại." : "Chưa có bài nào để học tiếp."}</Empty>
              <MoreLink href={COURSE_HREF}>Khóa học</MoreLink>
            </>
          )}
        </div>
        <span className="max-[479px]:hidden"><Emblem tone="text-pos"><GraduationCap className="size-10 sm:size-12" strokeWidth={1.6} /></Emblem></span>
      </div>
    </section>
  );
}

/** Phiên mới nhất trong các khối đã tải được, dùng cho pill trạng thái và cảnh báo lượt quét cũ. */
function priceSession(d: TodayData): string | null {
  const xs = [d.market.ok ? d.market.data.as_of : null, d.portfolio.ok ? d.portfolio.data.as_of : null, d.watchlist.ok ? d.watchlist.data.as_of : null].filter((x): x is string => !!x);
  return xs.length ? xs.sort().at(-1)!.slice(0, 10) : null;
}

/** Trang "Hôm nay": hàng chào và lối tắt; cột trái thị trường, tài sản giả lập, quy tắc bán; cột phải biến động, bộ lọc,
 *  giải đấu và khóa học, tiến độ khóa học. Thẻ cuối mỗi cột giãn để hai cột cao bằng nhau. Một cột khi ≤ 1080px. */
export function TodayView({ data }: { data: TodayData }) {
  const session = priceSession(data);
  const blocks = [data.market, data.portfolio, data.watchlist, data.scan, data.paper, data.contests, data.course];
  const failed = blocks.filter((s) => !s.ok).length;
  return (
    <div className="flex w-full flex-col gap-4 sm:gap-5">
      <SetStatus kind={failed === blocks.length ? "error" : "ok"} text={session ? `Dữ liệu đến ${fmtDate(session)}` : "Không tải được dữ liệu"} />
      <TodayHeader data={data} />
      <main className="grid w-full grid-cols-1 gap-4 sm:gap-5 wide:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-4 sm:gap-5">
          <MarketBlock s={data.market} />
          <PaperBlock s={data.paper} />
          <RulesBlock portfolio={data.portfolio} paper={data.paper} />
        </div>
        <div className="flex min-w-0 flex-col gap-4 sm:gap-5">
          <ChangesBlock portfolio={data.portfolio} watchlist={data.watchlist} />
          <FiltersBlock s={data.scan} priceAsOf={session} />
          <ContestCourseBlock contests={data.contests} course={data.course} />
          <CourseProgressBlock s={data.course} />
        </div>
      </main>
    </div>
  );
}
