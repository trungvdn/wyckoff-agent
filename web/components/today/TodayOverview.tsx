// Vùng Tổng quan của trang Hôm nay: thẻ Thị trường (điểm nhấn chính của trang) và thẻ Tài sản của bạn, trong đó Đầu tư
// giả lập (tiền ảo) và Danh mục thật (Nắm giữ) là hai khối tách hẳn, mỗi khối có nhãn nguồn và link riêng, không cộng gộp.
import type { ReactNode } from "react";
import { Briefcase, ChartLine, Wallet } from "lucide-react";
import { PLAN_REQUIRED } from "@/components/billing/PlanRequired";
import { INDEX_NAME, TREND, signColor } from "@/components/market/trend";
import { pnlTone } from "@/components/paper/labels";
import { cx } from "@/components/ui/Card";
import { fmtDate, fmtInt, fmtMillion, fmtMoney, fmtPct2, fmtPnl, fmtPrice } from "@/lib/format";
import { MARKET_HREF, PAPER_BOARD_HREF, PORTFOLIO_HREF } from "@/lib/market";
import type { MarketOverview, PaperOverview, Portfolio } from "@/lib/types";
import { TodayMarketLive } from "./TodayMarket";
import { Empty, Failed, MoreLink, PlanNotice, TodayCard, type Section } from "./parts";

const SPARK_BARS = 20;
const ICON = "size-4";

export function MarketCard({ s }: { s: Section<MarketOverview> }) {
  const link = <MoreLink href={MARKET_HREF}>Thị trường</MoreLink>;
  const icon = <ChartLine className={ICON} />;
  if (!s.ok) {
    return <TodayCard id="today-market" title="Thị trường" icon={icon} aside={link} tone="primary"><Failed message={s.error} code={s.code} /></TodayCard>;
  }
  const d = s.data;
  const t = d.trend.kind ? TREND[d.trend.kind] : null;
  const name = INDEX_NAME[d.symbol] ?? d.symbol;
  const summary = (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="font-mono text-[34px] leading-none font-semibold tracking-tight text-fg tabular-nums sm:text-[40px]">{fmtPrice(d.close)}</span>
        {d.change != null && (
          <span className={cx("font-mono text-[15px] font-semibold whitespace-nowrap tabular-nums", signColor(d.change))}>
            {d.change > 0 ? "▲ +" : d.change < 0 ? "▼ " : ""}{fmtPrice(d.change)} ({fmtPct2(d.change_pct)})
          </span>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
        {t ? (
          <>
            <span className={cx("inline-flex h-6 items-center gap-1.5 rounded px-2 text-xs font-semibold", t.chip)}>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <polyline points={t.points} />
              </svg>
              {t.label}
            </span>
            <span>từ {fmtDate(d.trend.since)} · {fmtInt(d.trend.sessions)} phiên</span>
          </>
        ) : (
          <Empty>Chưa đủ dữ liệu để xác định xu hướng.</Empty>
        )}
      </div>
    </div>
  );
  const fallback = d.bars.slice(-SPARK_BARS).map((b) => ({ t: b.t, c: b.c }));
  return (
    <TodayCard id="today-market" title={`Thị trường · ${name}`} icon={icon} aside={link} tone="primary"
      meta={`Đóng cửa phiên ${fmtDate(d.as_of)}`}>
      <TodayMarketLive summary={summary} fallback={fallback} />
    </TodayCard>
  );
}

/** Một chỉ số trong khối tài sản: nhãn nhỏ trên, số dưới; `lead` cho số chính của khối. */
function Figure({ label, children, tone, lead }: { label: string; children: ReactNode; tone?: string; lead?: boolean }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className={cx("m-0 font-mono font-semibold whitespace-nowrap tabular-nums", lead ? "text-2xl text-fg" : "text-[15px]", tone)}>{children}</dd>
    </div>
  );
}

/** Đầu khối nguồn dữ liệu: icon, tên nguồn, nhãn mô tả nguồn (tiền ảo, tài khoản thật) và link sang trang của nguồn. */
function SourceHead({ id, icon, title, note, link }: { id: string; icon: ReactNode; title: string; note: string; link: ReactNode }) {
  return (
    <div className="-my-1.5 flex items-center justify-between gap-x-3">
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-0.5">
        <span aria-hidden="true" className="flex text-muted">{icon}</span>
        <h4 id={id} className="m-0 text-[13px] font-semibold text-fg">{title}</h4>
        <span className="text-xs text-muted">{note}</span>
      </div>
      {link}
    </div>
  );
}

function PaperSummary({ s }: { s: Section<PaperOverview> }) {
  return (
    <section aria-labelledby="today-assets-paper" className="flex min-w-0 flex-col gap-3">
      <SourceHead id="today-assets-paper" icon={<Wallet className={ICON} />} title="Đầu tư giả lập" note="Tiền ảo"
        link={<MoreLink href={PAPER_BOARD_HREF} label="Mở Đầu tư giả lập">Mở</MoreLink>} />
      {s.ok ? (
        <dl className="m-0 grid grid-cols-[repeat(auto-fit,minmax(11rem,1fr))] gap-x-4 gap-y-3">
          <div className="col-span-full"><Figure label="Tài sản hiện tại (NAV)" lead>{fmtMoney(s.data.total)}</Figure></div>
          <Figure label="Lãi/lỗ trong phiên" tone={pnlTone(s.data.day_pnl_vnd)}>{fmtPnl(s.data.day_pnl_vnd, s.data.day_pnl_pct)}</Figure>
          <Figure label="Tiền khả dụng">{fmtMoney(s.data.available_cash)}</Figure>
        </dl>
      ) : (
        <Failed message={s.error} code={s.code} />
      )}
    </section>
  );
}

function HoldingsSummary({ s }: { s: Section<Portfolio> }) {
  const sum = s.ok ? s.data.summary : null;
  return (
    <section aria-labelledby="today-assets-real" className="flex min-w-0 flex-col gap-3">
      <SourceHead id="today-assets-real" icon={<Briefcase className={ICON} />} title="Danh mục thật" note="Nắm giữ do bạn nhập"
        link={<MoreLink href={PORTFOLIO_HREF} label="Mở Nắm giữ">Nắm giữ</MoreLink>} />
      {!s.ok ? (
        s.code === PLAN_REQUIRED ? <PlanNotice message={s.error} /> : <Failed message={s.error} code={s.code} />
      ) : !sum || sum.count === 0 ? (
        <Empty>Chưa có mã ở Nắm giữ.</Empty>
      ) : (
        <dl className="m-0 grid grid-cols-[repeat(auto-fit,minmax(9rem,1fr))] gap-x-4 gap-y-3">
          <Figure label={`Giá trị · ${fmtInt(sum.count)} mã`}>{fmtMillion(sum.value)}</Figure>
          <Figure label={`Phiên ${fmtDate(s.data.as_of)}`} tone={signColor(sum.day_pct)}>{fmtPct2(sum.day_pct)}</Figure>
        </dl>
      )}
    </section>
  );
}

/** Thẻ Tài sản của bạn: hai nguồn đứng riêng, vạch ngăn giữa; màn vừa (dưới `wide`, từ `md`) đặt cạnh nhau. */
export function AssetsCard({ paper, portfolio }: { paper: Section<PaperOverview>; portfolio: Section<Portfolio> }) {
  return (
    <TodayCard id="today-assets" title="Tài sản của bạn" tone="primary" meta="Hai nguồn riêng, số liệu không cộng gộp">
      <div className="grid gap-5 md:max-wide:grid-cols-2 md:max-wide:gap-6">
        <PaperSummary s={paper} />
        <div className="border-t border-line pt-5 md:max-wide:border-t-0 md:max-wide:border-l md:max-wide:pt-0 md:max-wide:pl-6">
          <HoldingsSummary s={portfolio} />
        </div>
      </div>
    </TodayCard>
  );
}
