// Trang "Hôm nay": năm khối gom từ các trang khác. Chỉ mô tả trạng thái và quy tắc đạt hay chưa,
// không xếp hạng, không khuyến nghị mua bán. Mỗi khối tự báo lỗi riêng, khối khác vẫn hiện.
import Link from "next/link";
import type { ReactNode } from "react";
import { PLAN_REQUIRED, PlanRequired } from "@/components/billing/PlanRequired";
import { SetStatus } from "@/components/layout/StatusContext";
import { INDEX_NAME, TREND, signColor } from "@/components/market/trend";
import { RuleBadges } from "@/components/portfolio/RulesPanel";
import { Card, CardHeader, Eyebrow, cx } from "@/components/ui/Card";
import { fmtDate, fmtPct2, fmtPrice } from "@/lib/format";
import { MARKET_HREF, PORTFOLIO_HREF, SCREENER_HREF, WATCHLIST_HREF, screenerFilterHref, symbolHref } from "@/lib/market";
import { attentionRows, changeText, changedRows, filterDiffs, nearDetail, nearRules, readyRules, ruleDetail } from "@/lib/today";
import type { HoldingChange, HoldingRow, MarketOverview, Portfolio, SavedFilter, ScanData, ScanRow, Watchlist } from "@/lib/types";

/** Dữ liệu của một khối, hoặc thông báo lỗi khi API của khối đó không trả được. */
export type Section<T> = { ok: true; data: T } | { ok: false; error: string; code?: string };

export interface TodayData {
  market: Section<MarketOverview>;
  portfolio: Section<Portfolio>;
  watchlist: Section<Watchlist>;
  scan: Section<{ latest: ScanData; previous: ScanData | null; saved: SavedFilter[] }>;
}

const MAX_CHIPS = 12;

function MoreLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-pos hover:text-pos-hover">
      {children}
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <polyline points="9 6 15 12 9 18" />
      </svg>
    </Link>
  );
}

function Block({ id, title, link, children }: { id: string; title: string; link?: ReactNode; children: ReactNode }) {
  return (
    <Card labelledBy={id}>
      <CardHeader className="-my-2">
        <Eyebrow id={id}>{title}</Eyebrow>
        {link}
      </CardHeader>
      {children}
    </Card>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="m-0 text-fg-2">{children}</p>;
}

function Failed({ message, code }: { message: string; code?: string }) {
  if (code === PLAN_REQUIRED) return <PlanRequired compact message={message} />; // khối cần gói (#36)
  return <p role="alert" className="m-0 text-event">Không tải được: {message}</p>;
}

function MarketBlock({ s }: { s: Section<MarketOverview> }) {
  const link = <MoreLink href={MARKET_HREF}>Thị trường</MoreLink>;
  if (!s.ok) return <Block id="today-market" title="Thị trường" link={link}><Failed message={s.error} code={s.code} /></Block>;
  const d = s.data;
  const t = d.trend.kind ? TREND[d.trend.kind] : null;
  const name = INDEX_NAME[d.symbol] ?? d.symbol;
  const up = d.trend.kind === "uptrend";
  return (
    <Block id="today-market" title={`Thị trường · ${name}`} link={link}>
      <div className="flex flex-wrap items-baseline gap-x-3">
        <span className="font-mono text-[26px] font-semibold tabular-nums">{fmtPrice(d.close)}</span>
        {d.change != null && (
          <span className={cx("font-mono text-sm font-medium tabular-nums", signColor(d.change))}>
            {d.change > 0 ? "+" : ""}{fmtPrice(d.change)} ({fmtPct2(d.change_pct)})
          </span>
        )}
        <span className="text-[13px] text-muted">phiên {fmtDate(d.as_of)}</span>
      </div>
      {t ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <span className={cx("inline-flex h-7 items-center gap-1.5 rounded-full px-3 font-semibold", t.chip)}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <polyline points={t.points} />
            </svg>
            {t.label}
          </span>
          <span className="text-[13px] text-muted">từ {fmtDate(d.trend.since)} · {d.trend.sessions} phiên</span>
        </div>
      ) : (
        <Empty>Chưa đủ dữ liệu để xác định xu hướng.</Empty>
      )}
      <dl className="m-0 grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-4">
        {d.returns.map((r) => (
          <div key={r.window} className="min-w-0">
            <dt className="text-xs text-muted">{r.window} phiên</dt>
            <dd className={cx("m-0 font-mono font-semibold tabular-nums", signColor(r.pct))}>{fmtPct2(r.pct)}</dd>
          </div>
        ))}
        <div className="min-w-0">
          <dt className="text-xs text-muted">So với đỉnh {d.drawdown.lookback} phiên</dt>
          <dd className="m-0 font-mono font-semibold text-event tabular-nums">{fmtPct2(d.drawdown.pct)}</dd>
        </div>
      </dl>
      {d.trend.kind && d.trend.kind !== "sideways" && d.trend.sma_fast != null && (
        <p className="m-0 text-[13px] text-fg-2">
          Mốc gần nhất: đóng cửa {up ? "dưới" : "trên"} {fmtPrice(d.trend.sma_fast)} (SMA{d.sma_periods[0]}) thì hết xu hướng {up ? "tăng" : "giảm"}.
        </p>
      )}
    </Block>
  );
}

function SymbolLink({ symbol }: { symbol: string }) {
  return <Link href={symbolHref(symbol)} className="inline-flex min-h-11 items-center font-mono text-base font-semibold hover:text-pos">{symbol}</Link>;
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

function RulesBlock({ s }: { s: Section<Portfolio> }) {
  const link = <MoreLink href={PORTFOLIO_HREF}>Danh mục</MoreLink>;
  const title = "Quy tắc bán";
  if (!s.ok) return <Block id="today-rules" title={title} link={link}><Failed message={s.error} code={s.code} /></Block>;
  const p = s.data;
  const rows = attentionRows(p.rows);
  const failed = p.rows.filter((r) => r.error);
  let body: ReactNode;
  if (!p.rows.length) body = <Empty>Chưa có mã nào trong danh mục. Thêm mã ở trang <Link href={PORTFOLIO_HREF} className="text-pos hover:text-pos-hover">Danh mục</Link> để theo dõi quy tắc bán.</Empty>;
  else if (!p.summary.rules_total) body = <Empty>Chưa đặt quy tắc bán nào cho {p.rows.length} mã đang giữ.</Empty>;
  else if (!rows.length) body = <Empty>Chưa mã nào đạt hoặc gần đạt quy tắc bán ({p.summary.symbols_with_rules} mã có quy tắc).</Empty>;
  else {
    body = (
      <ul className="m-0 flex list-none flex-col p-0">
        {rows.map((r) => {
          const fresh = (r.exit.loss.ready && r.exit.loss.fresh) || (r.exit.profit.ready && r.exit.profit.fresh);
          return (
            <li key={r.symbol} className="flex flex-col gap-1 border-t border-line py-2 first:border-t-0 first:pt-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <SymbolLink symbol={r.symbol} />
                <RuleBadges row={r} />
                {fresh && <span className="text-xs font-semibold text-fg">vừa đủ ở phiên cuối</span>}
              </div>
              <RuleLines row={r} />
            </li>
          );
        })}
      </ul>
    );
  }
  return (
    <Block id="today-rules" title={title} link={link}>
      {body}
      {failed.length > 0 && <p className="m-0 text-[13px] text-event">Không tải được dữ liệu của {failed.map((r) => r.symbol).join(", ")}.</p>}
      {rows.length > 0 && <p className="m-0 text-xs text-faint">Quy tắc do bạn đặt; hệ thống chỉ báo đạt hay chưa, quyết định bán thuộc về bạn.</p>}
    </Block>
  );
}

/** Danh sách mã kèm các thay đổi ở phiên cuối (đổi giai đoạn, đổi pha, cắt qua mức giá). */
function ChangeList({ rows }: { rows: { symbol: string; changes: HoldingChange[] | null }[] }) {
  return (
    <ul className="m-0 flex list-none flex-col p-0">
      {rows.map((r) => (
        <li key={r.symbol} className="flex flex-col gap-1 border-t border-line py-2 first:border-t-0 first:pt-0 sm:flex-row sm:items-baseline sm:gap-4">
          <span className="sm:w-16 sm:flex-none"><SymbolLink symbol={r.symbol} /></span>
          <ul className="m-0 flex min-w-0 list-none flex-col gap-1 p-0 text-[13px] text-fg-2">
            {r.changes!.map((c, i) => <li key={i}>{changeText(c)}</li>)}
          </ul>
        </li>
      ))}
    </ul>
  );
}

function ChangesBlock({ s }: { s: Section<Portfolio> }) {
  const title = "Thay đổi trong danh mục";
  if (!s.ok) return <Block id="today-changes" title={title}><Failed message={s.error} code={s.code} /></Block>;
  const p = s.data;
  const rows = changedRows(p.rows);
  const comparable = p.rows.some((r) => r.changes != null);
  let body: ReactNode;
  if (!p.rows.length) body = <Empty>Chưa có mã nào trong danh mục.</Empty>;
  else if (!comparable) body = <Empty>Chưa so được với phiên trước.</Empty>;
  else if (!rows.length) body = <Empty>Ở phiên cuối, không mã nào đổi giai đoạn, đổi pha hoặc cắt qua một mức giá.</Empty>;
  else body = <ChangeList rows={rows} />;
  return (
    <Block id="today-changes" title={title} link={p.as_of ? <span className="text-[13px] text-muted">phiên {fmtDate(p.as_of)} so với phiên trước</span> : undefined}>
      {body}
    </Block>
  );
}

/** Thay đổi trong danh sách theo dõi (#43): cùng cách so phiên như danh mục, không có số lượng hay giá vốn. */
function WatchChangesBlock({ s }: { s: Section<Watchlist> }) {
  const title = "Thay đổi trong danh sách theo dõi";
  const link = <MoreLink href={WATCHLIST_HREF}>Theo dõi</MoreLink>;
  if (!s.ok) return <Block id="today-watch" title={title} link={link}><Failed message={s.error} code={s.code} /></Block>;
  const w = s.data;
  const rows = w.rows.filter((r) => r.changes && r.changes.length > 0);
  const comparable = w.rows.some((r) => r.changes != null);
  let body: ReactNode;
  if (!w.rows.length) body = <Empty>Chưa theo dõi mã nào. Bấm Theo dõi ở trang cổ phiếu hoặc thêm mã ở trang <Link href={WATCHLIST_HREF} className="text-pos hover:text-pos-hover">Theo dõi</Link>.</Empty>;
  else if (!comparable) body = <Empty>Chưa so được với phiên trước.</Empty>;
  else if (!rows.length) body = <Empty>Ở phiên cuối, không mã nào trong {w.rows.length} mã theo dõi đổi giai đoạn, đổi pha hoặc cắt qua một mức giá.</Empty>;
  else body = <ChangeList rows={rows} />;
  return (
    <Block id="today-watch" title={title} link={link}>
      {w.as_of && w.rows.length > 0 && <p className="m-0 text-[13px] text-muted">Phiên {fmtDate(w.as_of)} so với phiên trước</p>}
      {body}
    </Block>
  );
}

function Chips({ rows }: { rows: ScanRow[] }) {
  const shown = rows.slice(0, MAX_CHIPS);
  return (
    <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
      {shown.map((r) => (
        <li key={r.symbol}>
          <Link
            href={symbolHref(r.symbol)}
            title={`${r.stage}${r.phase_title ? ` · ${r.phase_title}` : ""}`}
            className="inline-flex h-8 items-center rounded-full border border-line-strong px-3 font-mono text-[13px] font-semibold hover:border-pos hover:text-pos"
          >
            {r.symbol}
          </Link>
        </li>
      ))}
      {rows.length > shown.length && <li className="inline-flex h-8 items-center px-1 text-[13px] text-muted">+{rows.length - shown.length} mã</li>}
    </ul>
  );
}

function FiltersBlock({ s, priceAsOf }: { s: TodayData["scan"]; priceAsOf: string | null }) {
  const title = "Mã mới khớp bộ lọc";
  const link = <MoreLink href={SCREENER_HREF}>Lọc cổ phiếu</MoreLink>;
  if (!s.ok) return <Block id="today-filters" title={title} link={link}><Failed message={s.error} code={s.code} /></Block>;
  const { latest, previous, saved } = s.data;
  if (!latest.as_of) {
    return <Block id="today-filters" title={title} link={link}><Empty>Chưa có lượt quét nào. Bấm Quét lại ở trang Lọc cổ phiếu.</Empty></Block>;
  }
  const stale = priceAsOf != null && latest.as_of < priceAsOf;
  const diffs = filterDiffs(latest.rows, previous?.rows ?? null, saved);
  return (
    <Block id="today-filters" title={title} link={link}>
      <p className="m-0 text-[13px] text-muted">
        Quét phiên {fmtDate(latest.as_of)}
        {previous?.as_of ? ` so với phiên quét ${fmtDate(previous.as_of)}` : " · chưa có phiên quét trước để so"}
      </p>
      {stale && (
        <p role="status" className="m-0 text-[13px] text-event">
          Lượt quét cũ hơn dữ liệu giá (phiên {fmtDate(priceAsOf)}). Quét lại ở trang Lọc cổ phiếu để cập nhật.
        </p>
      )}
      {!saved.length ? (
        <Empty>Chưa lưu bộ lọc nào. Đặt điều kiện và bấm Lưu bộ lọc ở trang <Link href={SCREENER_HREF} className="text-pos hover:text-pos-hover">Lọc cổ phiếu</Link>.</Empty>
      ) : (
        <ul className="m-0 flex list-none flex-col p-0">
          {diffs.map((d) => (
            <li key={d.id} className="flex flex-col gap-1.5 border-t border-line py-2 first:border-t-0 first:pt-0">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                <Link href={screenerFilterHref(d.id)} className="inline-flex min-h-11 min-w-0 items-center font-semibold hover:text-pos">{d.name}</Link>
                <span className="text-[13px] text-muted">
                  <span className="font-mono text-fg">{d.total}</span> mã khớp
                  {previous && <> · <span className={cx("font-mono", d.fresh.length ? "text-pos" : "text-fg")}>{d.fresh.length}</span> mới</>}
                </span>
              </div>
              {previous && (d.fresh.length ? <Chips rows={d.fresh} /> : <p className="m-0 text-[13px] text-faint">Không có mã mới so với phiên quét trước.</p>)}
            </li>
          ))}
        </ul>
      )}
      <p className="m-0 text-xs text-faint">Bộ lọc do bạn định nghĩa; danh sách chỉ mô tả trạng thái, không xếp hạng hay khuyến nghị.</p>
    </Block>
  );
}

/** Phiên mới nhất trong các khối đã tải được, dùng cho pill trạng thái và cảnh báo lượt quét cũ. */
function priceSession(d: TodayData): string | null {
  const xs = [d.market.ok ? d.market.data.as_of : null, d.portfolio.ok ? d.portfolio.data.as_of : null, d.watchlist.ok ? d.watchlist.data.as_of : null].filter((x): x is string => !!x);
  return xs.length ? xs.sort().at(-1)!.slice(0, 10) : null;
}

/** Trang "Hôm nay": cột trái thị trường, quy tắc bán; cột phải thay đổi trong danh mục và danh sách theo dõi, mã mới khớp bộ lọc. Một cột khi ≤ 1080px. */
export function TodayView({ data }: { data: TodayData }) {
  const session = priceSession(data);
  const blocks = [data.market, data.portfolio, data.watchlist, data.scan];
  const failed = blocks.filter((s) => !s.ok).length;
  return (
    <>
      <SetStatus kind={failed === blocks.length ? "error" : "ok"} text={session ? `Dữ liệu đến ${fmtDate(session)}` : "Không tải được dữ liệu"} />
      <h1 className="sr-only">Hôm nay</h1>
      <main className="grid grid-cols-1 items-start gap-4 sm:gap-5 wide:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-4 sm:gap-5">
          <MarketBlock s={data.market} />
          <RulesBlock s={data.portfolio} />
        </div>
        <div className="flex min-w-0 flex-col gap-4 sm:gap-5">
          <ChangesBlock s={data.portfolio} />
          <WatchChangesBlock s={data.watchlist} />
          <FiltersBlock s={data.scan} priceAsOf={session} />
        </div>
      </main>
    </>
  );
}
