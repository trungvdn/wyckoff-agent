"use client";

// Mã của bạn: mã đang giữ ở Đầu tư giả lập, Nắm giữ và mã theo dõi trong một bảng, mỗi mã một dòng (wyckoff/today.py::symbol_rows).
import { Lock } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Segmented, Spark } from "@/components/market/parts";
import { shortName } from "@/components/paper/board/boardModel";
import { PRICE_STATE_CLS, pnlTone } from "@/components/paper/labels";
import { cx } from "@/components/ui/Card";
import { fmtBoardPrice, fmtChangePct, fmtMoney } from "@/lib/format";
import { PAPER_BOARD_HREF, PAPER_PORTFOLIO_HREF, paperOrderHref, PORTFOLIO_HREF, symbolHref, WATCHLIST_HREF } from "@/lib/market";
import type { TodayData, TodayRule, TodaySource, TodaySymbol } from "@/lib/today";
import { BUTTON_LINK, MoreLink, PartError, Zone } from "./parts";

type Tab = "all" | TodaySource;
const SOURCE: Record<TodaySource, string> = { paper: "Giả lập", holding: "Nắm giữ", watch: "Theo dõi" };
const HREF: Record<Tab, string> = { all: PAPER_PORTFOLIO_HREF, paper: PAPER_PORTFOLIO_HREF, holding: PORTFOLIO_HREF, watch: WATCHLIST_HREF };
const MORE: Record<TodaySource, string> = { paper: "Xem danh mục", holding: "Xem Nắm giữ", watch: "Xem Theo dõi" };
const RULE: Record<TodayRule, { label: string; cls: string }> = {
  loss_met: { label: "Đạt chốt lỗ", cls: "font-semibold text-neg" },
  profit_met: { label: "Đạt chốt lãi", cls: "font-semibold text-pos" },
  loss_near: { label: "Gần chốt lỗ", cls: "text-notice-warn" },
  profit_near: { label: "Gần chốt lãi", cls: "text-notice-warn" },
  set: { label: "Đã đặt", cls: "text-fg-2" },
  none: { label: "Chưa đặt", cls: "text-muted" },
};
const FIRST = 8;
const TH = "px-3 pb-2 text-left text-[13px] font-medium whitespace-nowrap text-muted first:pl-0 last:pr-0";
const TD = "border-t border-line px-3 py-2.5 align-middle first:pl-0 last:pr-0";

function Row({ r, tab }: { r: TodaySymbol; tab: Tab }) {
  const held = r.positions.filter((p) => tab === "all" || tab === "watch" || p.source === tab);
  const both = held.length > 1;      // giữ ở cả hai nơi: ghi rõ dòng nào là tiền ảo
  const state = r.state ? PRICE_STATE_CLS[r.state] : "text-muted";
  const alerts = held.filter((p) => p.rule !== "set" && p.rule !== "none");
  return (
    <tr className="group transition-colors hover:bg-sunken">
      <td className={cx(TD, "max-w-0 max-sm:w-[34%] sm:w-[28%]")}>
        <Link href={paperOrderHref(r.symbol)} className="flex min-h-11 flex-col justify-center rounded-sm">
          <span className="font-mono text-[15px] font-semibold text-fg">{r.symbol}</span>
          <span className="truncate text-[13px] text-muted">{shortName(r.name) || "Chưa có tên công ty"}</span>
          {alerts.map((p) => <span key={p.source} className={cx("text-[13px] md:hidden", RULE[p.rule].cls)}>{RULE[p.rule].label}{both && <span className="font-normal text-muted"> ({SOURCE[p.source].toLowerCase()})</span>}</span>)}
        </Link>
      </td>
      <td className={cx(TD, "w-28 max-md:hidden")}><Spark values={r.spark} className="h-8 w-full" /></td>
      <td className={cx(TD, "text-right whitespace-nowrap")}>
        <span className="block text-[15px] font-semibold text-fg">{fmtBoardPrice(r.price)}</span>
        <span className={cx("block text-[13px]", state)}>{r.price == null ? "Chưa có giá" : fmtChangePct(r.change_pct)}</span>
      </td>
      <td className={cx(TD, "text-right whitespace-nowrap max-md:pr-0")}>
        {held.length === 0 ? <span className="text-[13px] text-muted">Đang theo dõi</span> : held.map((p) => (
          <span key={p.source} className="block not-first:mt-2">
            <span className={cx("block text-[15px] font-semibold", pnlTone(p.pnl_vnd))}>{fmtMoney(p.pnl_vnd, true)}</span>
            <span className={cx("block text-[13px]", pnlTone(p.pnl_vnd))}>{both && <span className="text-muted">{SOURCE[p.source]} </span>}{fmtChangePct(p.pnl_pct)}</span>
          </span>
        ))}
      </td>
      <td className={cx(TD, "pl-8 text-sm max-wide:pr-0 max-md:hidden")}>
        {held.length === 0 ? <span className="text-muted">Không giữ</span> : held.map((p) => (
          <span key={p.source} className={cx("block", RULE[p.rule].cls)}>{RULE[p.rule].label}{both && <span className="font-normal text-muted"> ({SOURCE[p.source].toLowerCase()})</span>}</span>
        ))}
      </td>
      <td className={cx(TD, "text-sm max-wide:hidden")}>
        {r.stage_locked
          ? <Link href={symbolHref(r.symbol)} className="inline-flex min-h-11 items-center gap-1.5 text-muted underline-offset-4 hover:text-fg hover:underline"><Lock aria-hidden="true" className="size-3.5" />Mở trang phân tích để xem</Link>
          : r.stage ? <Link href={symbolHref(r.symbol)} className="inline-flex min-h-11 items-center text-fg-2 underline-offset-4 hover:text-fg hover:underline">{r.stage}</Link>
            : <span className="text-muted">Chưa có trong lượt quét</span>}
      </td>
    </tr>
  );
}

export function SymbolTable({ symbols, onRetry }: { symbols: TodayData["symbols"]; onRetry: () => void }) {
  const [tab, setTab] = useState<Tab>("all");
  const [open, setOpen] = useState(false);
  if (!symbols.ok) return <Zone id="ma-cua-ban" title="Mã của bạn"><PartError {...symbols} onRetry={onRetry} /></Zone>;
  const { rows, errors } = symbols.data;
  const down = errors.filter((e) => !e.code).map((e) => SOURCE[e.source]);
  const count = (s: TodaySource) => rows.filter((r) => r.sources.includes(s)).length;
  const sources = (Object.keys(SOURCE) as TodaySource[]).filter((s) => count(s) > 0);
  const now: Tab = tab !== "all" && !sources.includes(tab) ? "all" : tab;     // nguồn vừa hết mã sau lần tải lại
  const picked = now === "all" ? rows : rows.filter((r) => r.sources.includes(now));
  const shown = open ? picked : picked.slice(0, FIRST);
  return (
    <Zone id="ma-cua-ban" title="Mã của bạn"
      aside={sources.length > 1 ? (
        <div className="max-w-full overflow-x-auto tabular-nums [scrollbar-width:none]">
          <Segmented label="Nguồn mã" value={now} onChange={(v) => { setTab(v); setOpen(false); }}
            options={[{ id: "all" as Tab, label: `Tất cả ${rows.length}` }, ...sources.map((s) => ({ id: s as Tab, label: `${SOURCE[s]} ${count(s)}` }))]} />
        </div>
      ) : rows.length > 0 ? <MoreLink href={HREF[sources[0] ?? "all"]}>{MORE[sources[0]]}</MoreLink> : undefined}>
      {rows.length === 0 && errors.every((e) => e.code != null) ? (
        <div className="flex flex-col items-start gap-4 border-t border-line pt-5">
          <p className="m-0 max-w-[60ch] text-[15px] leading-relaxed text-pretty text-fg-2">
            Bạn chưa giữ hay theo dõi mã nào. Mua thử một mã bằng vốn ảo, hoặc thêm mã vào Theo dõi để giá và trạng thái hiện ở đây.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link href={PAPER_BOARD_HREF} className={BUTTON_LINK.primary}>Mở bảng giá</Link>
            <Link href={WATCHLIST_HREF} className={BUTTON_LINK.ghost}>Thêm mã theo dõi</Link>
          </div>
        </div>
      ) : rows.length > 0 && (
        <table className="w-full border-collapse tabular-nums">
          <thead>
            <tr>
              <th scope="col" className={TH}>Mã</th>
              <th scope="col" className={cx(TH, "max-md:hidden")}>30 phiên</th>
              <th scope="col" className={cx(TH, "text-right")}>Giá</th>
              <th scope="col" className={cx(TH, "text-right max-md:pr-0")}>Lãi lỗ tạm tính</th>
              <th scope="col" className={cx(TH, "pl-8 max-md:hidden")}>Quy tắc bán</th>
              <th scope="col" className={cx(TH, "max-wide:hidden")}>Giai đoạn Wyckoff</th>
            </tr>
          </thead>
          <tbody>{shown.map((r) => <Row key={r.symbol} r={r} tab={now} />)}</tbody>
        </table>
      )}
      {picked.length > FIRST && (
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}
          className="inline-flex min-h-11 cursor-pointer items-center self-start text-sm font-medium text-fg-2 hover:text-fg">
          {open ? "Thu gọn" : `Xem thêm ${picked.length - FIRST} mã`}
        </button>
      )}
      {errors.filter((e) => e.code).map((e) => <PartError key={e.source} detail={e.detail} code={e.code} onRetry={onRetry} className="border-t border-line pt-3" />)}
      {down.length > 0 && <PartError detail={`Chưa tải được mã ở ${down.join(", ")}.`} code={null} onRetry={onRetry} className="border-t border-line pt-3" />}
    </Zone>
  );
}
