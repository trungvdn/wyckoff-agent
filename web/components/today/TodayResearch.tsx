// Vùng Biến động và nghiên cứu của trang Hôm nay: thay đổi pha, giai đoạn Wyckoff của mã ở Nắm giữ và Theo dõi, biến
// động giá trong danh sách theo dõi, rồi bảng nhóm giai đoạn và bộ lọc đã lưu với mã mới vào so với phiên quét trước.
// Chỉ mô tả trạng thái do engine tính, không xếp hạng, không khuyến nghị.
import Link from "next/link";
import { Activity, Funnel } from "lucide-react";
import { PLAN_REQUIRED } from "@/components/billing/PlanRequired";
import { signColor } from "@/components/market/trend";
import { cx } from "@/components/ui/Card";
import { fmtDate, fmtInt, fmtPct2, fmtPrice } from "@/lib/format";
import { SCREENER_HREF, WATCHLIST_HREF, screenerFilterHref, symbolHref } from "@/lib/market";
import { changeText, changedRows, filterDiffs, mergeFresh, stageEntries, topMovers } from "@/lib/today";
import type { HoldingChange, Portfolio, ScanRow, Watchlist } from "@/lib/types";
import { Empty, Failed, MoreLink, Rows, SubHead, SymbolLink, Tag, TodayCard, type Section, type TodayData } from "./parts";

const MAX_CHIPS = 12;
const MAX_CHANGES = 6;
const MAX_MOVERS = 5;
const ICON = "size-4";

/** Đổi giai đoạn, đổi pha xếp trước cắt mức giá: thay đổi theo Wyckoff nổi bật hơn. */
const wyckoffFirst = (cs: HoldingChange[]) => [...cs].sort((a, b) => Number(a.kind === "level") - Number(b.kind === "level"));

export function ChangesCard({ portfolio, watchlist }: { portfolio: Section<Portfolio>; watchlist: Section<Watchlist> }) {
  const title = "Biến động Wyckoff";
  const icon = <Activity className={ICON} />;
  const link = <MoreLink href={WATCHLIST_HREF}>Theo dõi</MoreLink>;
  if (!portfolio.ok && !watchlist.ok) {
    return <TodayCard id="today-changes" title={title} icon={icon} aside={link}><Failed message={watchlist.error} code={watchlist.code} /></TodayCard>;
  }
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
  const watchCount = watchlist.ok ? watchlist.data.rows.length : 0;
  const meta = [
    watchlist.ok && `${fmtInt(watchCount)} mã theo dõi`,
    asOf && `phiên ${fmtDate(asOf)} so với phiên trước`,
  ].filter(Boolean).join(" · ");
  return (
    <TodayCard id="today-changes" title={title} icon={icon} aside={link} meta={meta || undefined}>
      <div className="flex flex-col gap-1">
        <SubHead id="today-changes-phase" aside={rows.length ? `${fmtInt(rows.length)} mã thay đổi${rows.length > shown.length ? ` · hiện ${fmtInt(shown.length)}` : ""}` : undefined}>
          Thay đổi pha, giai đoạn và mức giá
        </SubHead>
        {nothingTracked ? (
          <Empty>Chưa có mã ở Nắm giữ hay danh sách theo dõi. Bấm Theo dõi ở trang cổ phiếu để thêm mã.</Empty>
        ) : !shown.length ? (
          <Empty>Ở phiên cuối, không mã nào đổi giai đoạn, đổi pha hoặc cắt qua một mức giá.</Empty>
        ) : (
          <Rows label="Mã thay đổi ở phiên cuối">
            {shown.map((r) => (
              <li key={r.symbol} className="flex flex-col gap-0.5 py-1.5 sm:flex-row sm:items-baseline sm:gap-3">
                <span className="flex flex-none items-center gap-2 sm:w-36"><SymbolLink symbol={r.symbol} /><Tag>{r.source}</Tag></span>
                <ul className="m-0 flex min-w-0 list-none flex-col gap-0.5 p-0 text-[13px] text-fg-2">
                  {r.changes.map((c, i) => <li key={i}>{changeText(c)}</li>)}
                </ul>
              </li>
            ))}
          </Rows>
        )}
        {!portfolio.ok && portfolio.code !== PLAN_REQUIRED && <p className="m-0 text-[13px] text-event">Không tải được Nắm giữ: {portfolio.error}</p>}
      </div>
      {watchlist.ok && movers.length > 0 && (
        <div className="flex flex-col gap-1 border-t border-line pt-3">
          <SubHead aside="Giá · % phiên cuối">Biến động giá trong danh sách theo dõi</SubHead>
          <Rows label="Mã theo dõi biến động giá lớn nhất phiên cuối">
            {movers.map((r) => (
              <li key={r.symbol} className="grid grid-cols-[4.5rem_minmax(0,1fr)_auto] items-center gap-x-3">
                <SymbolLink symbol={r.symbol} />
                <span className="min-w-0 truncate text-xs text-muted" title={`${r.stage} · Pha ${r.phase}`}>{r.stage} · Pha {r.phase}</span>
                <span className="flex items-baseline gap-3 font-mono text-[13px] tabular-nums">
                  <span>{fmtPrice(r.price)}</span>
                  <span className={cx("min-w-16 text-right font-semibold", signColor(r.day_pct))}>{fmtPct2(r.day_pct)}</span>
                </span>
              </li>
            ))}
          </Rows>
        </div>
      )}
      {!watchlist.ok && <Failed message={watchlist.error} code={watchlist.code} bare />}
    </TodayCard>
  );
}

/** Một dòng của bảng nhóm: nhóm giai đoạn (không có link) hoặc bộ lọc đã lưu (mở trang Lọc cổ phiếu với bộ lọc đó). */
interface FilterLine { key: string; label: string; kind: string; href: string | null; total: number; fresh: ScanRow[] }

/** Chip mã mới, mỗi mã một lần; nhãn nhỏ là nhóm đầu tiên mã vừa vào (+N khi vào nhiều nhóm), đủ tên ở tooltip. */
function Chips({ items }: { items: { row: ScanRow; labels: string[] }[] }) {
  const shown = items.slice(0, MAX_CHIPS);
  return (
    <ul aria-label="Mã mới vào" className="m-0 flex list-none flex-wrap gap-1.5 p-0">
      {shown.map(({ row: r, labels }) => (
        <li key={r.symbol}>
          <Link
            href={symbolHref(r.symbol)}
            title={`${r.stage}${r.phase_title ? ` · ${r.phase_title}` : ""} · mới vào: ${labels.join(", ")}`}
            className="inline-flex h-11 items-center gap-1.5 rounded-md border border-line-strong px-2.5 text-[13px] hover:border-pos hover:text-pos sm:h-8"
          >
            <span className="font-mono font-semibold">{r.symbol}</span>
            <span className="max-w-32 truncate text-[11px] text-muted">{labels[0]}{labels.length > 1 && ` +${fmtInt(labels.length - 1)}`}</span>
          </Link>
        </li>
      ))}
      {items.length > shown.length && <li className="inline-flex h-11 items-center px-1 text-[13px] text-muted sm:h-8">+{fmtInt(items.length - shown.length)} mã</li>}
    </ul>
  );
}

export function FiltersCard({ s, priceAsOf }: { s: TodayData["scan"]; priceAsOf: string | null }) {
  const title = "Bộ lọc Wyckoff";
  const icon = <Funnel className={ICON} />;
  const link = <MoreLink href={SCREENER_HREF}>Lọc cổ phiếu</MoreLink>;
  if (!s.ok) return <TodayCard id="today-filters" title={title} icon={icon} aside={link}><Failed message={s.error} code={s.code} /></TodayCard>;
  const { latest, previous, saved } = s.data;
  if (!latest.as_of) {
    return <TodayCard id="today-filters" title={title} icon={icon} aside={link}><Empty>Chưa có lượt quét nào. Bấm Quét lại ở trang Lọc cổ phiếu.</Empty></TodayCard>;
  }
  const stale = priceAsOf != null && latest.as_of < priceAsOf;
  // Một danh sách thống nhất: nhóm giai đoạn Wyckoff rồi bộ lọc đã lưu; mã mới gộp một lần ở dưới
  const lists: FilterLine[] = [
    ...stageEntries(latest.rows, previous?.rows ?? null).map((g) => ({ key: `g-${g.key}`, label: g.label, kind: "Giai đoạn", href: null, total: g.total, fresh: g.rows })),
    ...filterDiffs(latest.rows, previous?.rows ?? null, saved).map((d) => ({ key: `f-${d.id}`, label: d.name, kind: "Bộ lọc", href: screenerFilterHref(d.id), total: d.total, fresh: d.fresh })),
  ];
  const fresh = mergeFresh(lists.map((l) => ({ label: l.label, rows: l.fresh })));
  return (
    <TodayCard id="today-filters" title={title} icon={icon} aside={link}
      meta={`Quét phiên ${fmtDate(latest.as_of)}${previous?.as_of ? ` so với phiên quét ${fmtDate(previous.as_of)}` : " · chưa có phiên quét trước để so"}`}>
      {stale && (
        <p role="status" className="m-0 rounded-md bg-event-soft px-3 py-2 text-[13px] text-event">
          Lượt quét cũ hơn dữ liệu giá (phiên {fmtDate(priceAsOf)}). Quét lại ở trang Lọc cổ phiếu để cập nhật.
        </p>
      )}
      <table className="w-full border-collapse text-[13px]">
        <caption className="sr-only">Số mã theo nhóm giai đoạn Wyckoff và bộ lọc đã lưu</caption>
        <thead>
          <tr className="text-left text-xs text-muted">
            <th scope="col" className="pb-1.5 font-medium">Nhóm</th>
            <th scope="col" className="pb-1.5 text-right font-medium">Số mã</th>
            {previous && <th scope="col" className="pb-1.5 pl-4 text-right font-medium">Mới vào</th>}
          </tr>
        </thead>
        <tbody>
          {lists.map((l) => (
            <tr key={l.key} className="border-t border-line">
              <th scope="row" className="py-1 text-left font-normal">
                <span className="flex min-h-9 flex-wrap items-center gap-x-2">
                  {l.href ? <Link href={l.href} className="inline-flex min-h-9 items-center font-semibold hover:text-pos">{l.label}</Link> : <span className="font-semibold">{l.label}</span>}
                  <Tag>{l.kind}</Tag>
                </span>
              </th>
              <td className="py-1 text-right font-mono tabular-nums">{fmtInt(l.total)}</td>
              {previous && <td className={cx("py-1 pl-4 text-right font-mono tabular-nums", l.fresh.length ? "text-pos" : "text-muted")}>{l.fresh.length ? `+${fmtInt(l.fresh.length)}` : "0"}</td>}
            </tr>
          ))}
        </tbody>
      </table>
      {previous && (
        <div className="flex flex-col gap-2 border-t border-line pt-3">
          <SubHead aside={fresh.length ? `${fmtInt(fresh.length)} mã` : undefined}>Mã mới vào so với phiên quét trước</SubHead>
          {fresh.length ? <Chips items={fresh} /> : <Empty>Không có mã mới vào nhóm hay bộ lọc nào.</Empty>}
        </div>
      )}
      {!saved.length && <p className="m-0 text-xs text-muted">Chưa lưu bộ lọc nào. Lưu bộ lọc ở trang <Link href={SCREENER_HREF} className="text-pos hover:text-pos-hover">Lọc cổ phiếu</Link> để thêm vào danh sách.</p>}
      <p className="m-0 mt-auto text-xs text-faint">Nhóm theo giai đoạn engine xác định; danh sách chỉ mô tả trạng thái, không xếp hạng hay khuyến nghị.</p>
    </TodayCard>
  );
}
