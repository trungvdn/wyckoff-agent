// Vùng Vị thế và quy tắc bán của trang Hôm nay: hai thẻ theo nguồn. Đầu tư giả lập: mỗi mã đang giữ một dòng gồm khối
// lượng, giá, lãi/lỗ trong phiên và trạng thái quy tắc bán. Danh mục thật (Nắm giữ): mã đạt, gần đạt quy tắc bán (như
// tin Telegram) và mã chưa có quy tắc. Chỉ báo quy tắc đạt hay chưa, không khuyến nghị mua bán.
import Link from "next/link";
import { Briefcase, Wallet } from "lucide-react";
import { PLAN_REQUIRED } from "@/components/billing/PlanRequired";
import { PRICE_STATE_CLS, pnlTone } from "@/components/paper/labels";
import { RuleBadges } from "@/components/portfolio/RulesPanel";
import { cx } from "@/components/ui/Card";
import { fmtBoardPrice, fmtDate, fmtInt, fmtPnl } from "@/lib/format";
import { PAPER_HREF, PORTFOLIO_HREF, paperOrderHref } from "@/lib/market";
import { attentionRows, nearDetail, nearRules, readyRules, ruleDetail } from "@/lib/today";
import type { HoldingRow, PaperOverview, PaperPosition, Portfolio } from "@/lib/types";
import { Empty, Failed, MoreLink, Rows, SymbolLink, TodayCard, type Section } from "./parts";

/** Số dòng tối thiểu của danh sách mã giả lập; mã đạt, gần đạt hay chưa có quy tắc luôn hiện dù vượt số này. */
const MAX_POSITIONS = 6;
const ICON = "size-4";

const paperRuleHref = (symbol: string) => paperOrderHref(symbol, true);

function SetupLink({ href, symbol }: { href: string; symbol: string }) {
  return (
    <Link href={href} aria-label={`Thiết lập quy tắc bán cho ${symbol}`}
      className="inline-flex h-11 shrink-0 items-center rounded-md border border-line-strong px-3 text-[13px] font-medium whitespace-nowrap text-fg hover:border-pos hover:text-pos sm:h-8">
      + Thiết lập
    </Link>
  );
}

const PILL = "inline-flex h-6 items-center rounded px-2 text-xs font-semibold whitespace-nowrap";

/** Nhãn quy tắc của mã giả lập: đạt thì Chốt lỗ / Chốt lãi, chưa đạt mà gần thì Gần đạt, đã có quy tắc mà chưa gần thì
 *  "Chưa đạt"; chưa có quy tắc thì null (dòng hiện nút Thiết lập). */
function paperRuleState(p: PaperPosition): { key: string; text: string; cls: string }[] | null {
  if (p.rule_count === 0) return null;
  const pills: { key: string; text: string; cls: string }[] = [];
  if (p.exit.loss.ready) pills.push({ key: "l", text: "Chốt lỗ", cls: "bg-neg-soft text-neg" });
  if (p.exit.profit.ready) pills.push({ key: "p", text: "Chốt lãi", cls: "bg-pos-soft text-pos" });
  if (!pills.length && (p.exit.loss.near || p.exit.profit.near)) pills.push({ key: "n", text: "Gần đạt", cls: "bg-event-soft text-event" });
  if (!pills.length) pills.push({ key: "q", text: "Chưa đạt", cls: "bg-raised text-muted" });
  return pills;
}

const flagged = (p: PaperPosition) => p.rule_count === 0 || p.exit.loss.ready || p.exit.profit.ready || p.exit.loss.near || p.exit.profit.near;

function PaperPositionRow({ p }: { p: PaperPosition }) {
  const pills = paperRuleState(p);
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 py-2 sm:grid-cols-[minmax(5.5rem,auto)_minmax(0,1fr)_auto]">
      <span className="flex min-w-0 items-baseline gap-2">
        <SymbolLink symbol={p.symbol} href={paperOrderHref(p.symbol)} label={`Mở Đặt lệnh với ${p.symbol}`} />
        <span className="text-xs whitespace-nowrap text-muted tabular-nums">{fmtInt(p.quantity)} cp</span>
      </span>
      <span className="col-span-2 row-start-2 flex min-w-0 flex-wrap items-center gap-2 sm:col-span-1 sm:col-start-2 sm:row-start-1">
        {pills ? pills.map((x) => <span key={x.key} className={cx(PILL, x.cls)}>{x.text}</span>) : (
          <>
            <span className="text-xs text-muted">Chưa có quy tắc bán</span>
            <SetupLink href={paperRuleHref(p.symbol)} symbol={p.symbol} />
          </>
        )}
      </span>
      <span className="col-start-2 row-start-1 flex flex-col items-end font-mono text-[13px] tabular-nums sm:col-start-3">
        <span className={p.price_state ? PRICE_STATE_CLS[p.price_state] : undefined}>{fmtBoardPrice(p.price)}</span>
        <span className={cx("whitespace-nowrap", pnlTone(p.day_pnl_vnd))}>{fmtPnl(p.day_pnl_vnd, p.day_pnl_pct)}</span>
      </span>
    </li>
  );
}

export function PaperPositionsCard({ s }: { s: Section<PaperOverview> }) {
  const link = <MoreLink href={PAPER_HREF}>Đặt lệnh</MoreLink>;
  const title = "Đầu tư giả lập";
  const icon = <Wallet className={ICON} />;
  if (!s.ok) return <TodayCard id="today-paper" title={title} icon={icon} aside={link}><Failed message={s.error} code={s.code} /></TodayCard>;
  const held = s.data.positions.filter((p) => p.quantity > 0);
  // Mã cần để ý (đạt, gần đạt, chưa có quy tắc) luôn hiện; còn chỗ thì thêm mã khác, giữ thứ tự của API
  const need = held.filter(flagged);
  const rest = held.filter((p) => !flagged(p));
  const shown = [...need, ...rest.slice(0, Math.max(0, MAX_POSITIONS - need.length))];
  const shownSet = new Set(shown.map((p) => p.symbol));
  const ordered = held.filter((p) => shownSet.has(p.symbol));
  return (
    <TodayCard id="today-paper" title={title} icon={icon} aside={link}
      meta={held.length ? `${fmtInt(held.length)} mã đang giữ · giá, lãi/lỗ trong phiên${s.data.day_session ? ` ${fmtDate(s.data.day_session)}` : ""}` : "Tiền ảo"}>
      {held.length === 0 ? (
        <Empty>Chưa giữ mã nào. Mở <Link href={PAPER_HREF} className="font-medium text-cta hover:underline">Đặt lệnh</Link> để mua bằng tiền ảo.</Empty>
      ) : (
        <Rows label="Mã đang giữ ở Đầu tư giả lập">
          {ordered.map((p) => <PaperPositionRow key={p.symbol} p={p} />)}
          {held.length > ordered.length && (
            <li className="pt-1"><MoreLink href={PAPER_HREF}>Xem thêm {fmtInt(held.length - ordered.length)} mã</MoreLink></li>
          )}
        </Rows>
      )}
    </TodayCard>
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

export function HoldingsRulesCard({ s }: { s: Section<Portfolio> }) {
  const title = "Danh mục thật · Nắm giữ";
  const icon = <Briefcase className={ICON} />;
  const link = <MoreLink href={PORTFOLIO_HREF}>Nắm giữ</MoreLink>;
  // Cần gói: thẻ Tài sản phía trên đã có link Nâng cấp gói, ở đây chỉ một dòng
  if (!s.ok) return <TodayCard id="today-holdings" title={title} icon={icon} aside={link}><Failed message={s.error} code={s.code} bare={s.code === PLAN_REQUIRED} /></TodayCard>;
  const rows = s.data.rows;
  const ok = rows.filter((r) => !r.error);
  const attention = attentionRows(rows);
  const missing = ok.filter((r) => r.rules.length === 0);
  const quiet = ok.length - missing.length - attention.filter((r) => !r.error).length;
  const failed = rows.filter((r) => r.error);
  return (
    <TodayCard id="today-holdings" title={title} icon={icon} aside={link}
      meta={rows.length ? `${fmtInt(rows.length)} mã đang giữ · quy tắc bán theo phiên ${fmtDate(s.data.as_of)}` : undefined}>
      {rows.length === 0 ? (
        <Empty>Chưa có mã ở Nắm giữ. Quy tắc bán đặt cho mã đang giữ sẽ được theo dõi ở đây.</Empty>
      ) : (
        <>
          {(attention.length > 0 || missing.length > 0) && (
            <Rows label="Mã đạt, gần đạt hoặc chưa có quy tắc bán">
              {attention.map((r) => {
                const fresh = (r.exit.loss.ready && r.exit.loss.fresh) || (r.exit.profit.ready && r.exit.profit.fresh);
                return (
                  <li key={r.symbol} className="flex flex-col gap-1 py-2">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <SymbolLink symbol={r.symbol} />
                      <RuleBadges row={r} />
                      {fresh && <span className="text-xs font-medium text-fg-2">vừa đủ ở phiên cuối</span>}
                    </div>
                    <RuleLines row={r} />
                  </li>
                );
              })}
              {missing.map((r) => (
                <li key={r.symbol} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2">
                  <span className="flex min-w-0 items-baseline gap-2">
                    <SymbolLink symbol={r.symbol} />
                    <span className="text-xs text-muted">Chưa có quy tắc bán</span>
                  </span>
                  <SetupLink href={PORTFOLIO_HREF} symbol={r.symbol} />
                </li>
              ))}
            </Rows>
          )}
          {!attention.length && !missing.length && quiet === 0 && failed.length === 0 && <Empty>Chưa mã nào đạt hoặc gần đạt quy tắc bán.</Empty>}
          {quiet > 0 && <p className="m-0 text-xs text-muted"><span className="font-mono">{fmtInt(quiet)}</span> mã khác đã có quy tắc, chưa đạt hay gần đạt.</p>}
          {failed.length > 0 && <p className="m-0 text-[13px] text-event">Không tải được dữ liệu của {failed.map((r) => r.symbol).join(", ")}.</p>}
        </>
      )}
    </TodayCard>
  );
}
