"use client";

// Tab Sổ lệnh của Đầu tư giả lập (#85): mọi lệnh của tài khoản ảo hiện tại (tối đa 500 lệnh gần nhất API trả), số lệnh
// theo trạng thái, lọc theo trạng thái, chiều, mã, ngày phiên ngay trên trình duyệt; bấm một dòng mở ngăn chi tiết.
import styles from "./PaperOrders.module.css";
import { useEffect, useState } from "react";
import { ExportLink } from "@/components/forward/ForwardTestView";
import { errMessage } from "@/components/portfolio/orderFormBits";
import { Button } from "@/components/ui/Button";
import { Card, cx } from "@/components/ui/Card";
import { PAPER_EXPORT_ORDERS, cancelPaperOrder, getPaperOrders, withPaperAccount } from "@/lib/api";
import { fmtBoardPrice, fmtDate, fmtInt, fmtTime } from "@/lib/format";
import { rememberPaperTab } from "@/lib/paperTabCache";
import type { PaperOrder } from "@/lib/types";
import { isConverted, limitNote, orderPriceText, SIDE } from "./labels";
import { CancelOrderDialog } from "./CancelOrder";
import { ModifyOrderDialog } from "./lazyDialogs";
import { MatchedBar, PriorNote } from "./Matched";
import { OrderDetailDrawer } from "./OrderDetail";
import { usePaperAccount } from "./PaperAccount";
import { usePaperTabActivated } from "./PaperTabShell";
import { SideBadge, StatusBadge } from "./ui/Badges";
import { EmptyState } from "./ui/EmptyState";
import { SearchInput, Segmented } from "./ui/Filters";
import { ArrowDown, ArrowUp, CalendarDays, ChevronRight, CircleCheck, CircleX, Clock3, Info, ListFilter, RotateCcw } from "lucide-react";
import { T_HEAD, T_TABLE, T_WRAP, TD, TD_MUTED, TD_NUM, TH, TH_NUM, TR_CLICK } from "./ui/table";

type StatusFilter = "all" | "open" | "matched" | "closed";
type SideFilter = "all" | "buy" | "sell";

/** Nhóm trạng thái của bộ lọc: chờ khớp (cả lệnh chờ hủy, đã sửa chờ chốt), có khớp, hủy hoặc hết hạn không khớp. */
function statusGroup(o: PaperOrder): Exclude<StatusFilter, "all"> {
  if (o.status === "pending") return "open";
  if (o.status === "filled" || o.status === "partial") return "matched";
  return "closed";
}

const groups = [
  { id: "all", label: "Tất cả lệnh", Icon: ListFilter, tone: "text-fg", tile: "bg-index/15 text-index", active: "border-index bg-index/10", fill: "bg-line" },
  { id: "open", label: "Chờ khớp", Icon: Clock3, tone: "text-ref", tile: "bg-ref/10 text-ref", active: "border-ref bg-ref/5", fill: "bg-ref" },
  { id: "matched", label: "Đã khớp", Icon: CircleCheck, tone: "text-pos", tile: "bg-pos/10 text-pos", active: "border-pos bg-pos/5", fill: "bg-pos" },
  { id: "closed", label: "Hủy, hết hạn", Icon: CircleX, tone: "text-fg-2", tile: "bg-raised text-muted", active: "border-muted bg-raised", fill: "bg-muted" },
] as const;

/** Giữ lịch và nhập bàn phím của trình duyệt, hiện ngày Việt Nam khi rời ô. */
function SessionDate({ label, value, min, max, onChange }: {
  label: string; value: string; min?: string; max?: string; onChange: (day: string) => void;
}) {
  return (
    <label className="relative flex h-9 min-w-0 items-center gap-2 rounded-lg border border-line-strong px-2.5 text-[13px] hover:border-muted focus-within:border-pos @4xl:w-40">
      <input type="date" aria-label={label} value={value} min={min || undefined} max={max || undefined}
        onChange={(e) => onChange(e.target.value)}
        className="peer absolute inset-0 h-full w-full min-w-0 cursor-pointer px-2 opacity-0 outline-none focus:opacity-100 [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:inset-0 [&::-webkit-calendar-picker-indicator]:size-auto [&::-webkit-calendar-picker-indicator]:cursor-pointer focus:[&::-webkit-calendar-picker-indicator]:static" />
      <CalendarDays aria-hidden="true" className="size-4 shrink-0 text-muted peer-focus:hidden" />
      <span className={cx("truncate tabular-nums peer-focus:hidden", !value && "text-muted")}>{value ? fmtDate(value) : label}</span>
    </label>
  );
}

export function PaperOrdersView({ initial }: { initial: PaperOrder[] }) {
  const account = usePaperAccount();
  // Dữ liệu server chỉ dành cho lần mở đầu. Đổi tài khoản thì bỏ cả bộ lọc và hộp xác nhận cũ.
  const [source, setSource] = useState<{ account: string | null } | null>({ account });
  if (source && source.account !== account) setSource(null);
  return <AccountOrders key={account ?? ""} account={account} initial={source ? initial : null} />;
}

function AccountOrders({ account, initial }: {
  account: string | null; initial: PaperOrder[] | null;
}) {
  const [data, setOrders] = useState(initial);
  const [busy, setBusy] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<PaperOrder | null>(null);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const [status, setStatus] = useState<StatusFilter>("all");
  const [side, setSide] = useState<SideFilter>("all");
  const [oldestFirst, setOldestFirst] = useState(false);
  const [query, setQuery] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [detailId, setDetailId] = useState<number | null>(null);
  const [editing, setEditing] = useState<PaperOrder | null>(null);
  // Bản cho loading.tsx khi quay lại tab (lib/paperTabCache.ts): luôn là danh sách đầy đủ, lọc chỉ ở trình duyệt
  useEffect(() => { if (data) rememberPaperTab("orders", account, data); }, [data, account]);

  // Quay lại tab (PaperTabShell giữ sống) thì tải lại; lần đầu đã có dữ liệu từ server, đổi tài khoản thì tải lại
  usePaperTabActivated("orders", () => setTick((t) => t + 1));
  useEffect(() => {
    if (tick === 0 && initial !== null) return;
    const ctrl = new AbortController();
    getPaperOrders("all", ctrl.signal, account).then((r) => { setOrders(r.orders); setError(null); }).catch((err: unknown) => {
      if (!(err instanceof Error && err.name === "AbortError")) setError(errMessage(err, "Không tải được sổ lệnh.").message);
    });
    return () => ctrl.abort();
  }, [tick, account, initial]);

  // Hủy lệnh qua hộp xác nhận: bấm nút hủy chỉ mở hộp, lệnh chỉ bị hủy khi người dùng bấm "Hủy lệnh" trong hộp
  function askCancel(o: PaperOrder) {
    setCancelError(null);
    setConfirming(o);
  }

  async function cancel(o: PaperOrder) {
    setBusy(o.id);
    setCancelError(null);
    try {
      await cancelPaperOrder(o.id);
      setConfirming(null);
      setTick((t) => t + 1);
    } catch (err) {
      setCancelError(errMessage(err, "Không hủy được lệnh.").message);
    } finally {
      setBusy(null);
    }
  }

  if (!data) {
    return (
      <Card>
        {error ? <div role="alert" className="flex items-center gap-3 text-sm text-neg">
          {error}<Button variant="ghost" onClick={() => setTick((t) => t + 1)}>Thử lại</Button>
        </div> : <p role="status" className="text-sm text-muted">Đang tải sổ lệnh…</p>}
      </Card>
    );
  }
  const orders = data;
  const q = query.trim().toUpperCase();
  const byStatus = (o: PaperOrder) => status === "all" || statusGroup(o) === status;
  const bySide = (o: PaperOrder) => side === "all" || o.side === side;
  const byRest = (o: PaperOrder) => (!q || o.symbol.includes(q)) && (!from || o.session_date >= from) && (!to || o.session_date <= to);
  const shown = orders.filter((o) => byStatus(o) && bySide(o) && byRest(o));
  shown.sort((a, b) => (oldestFirst ? 1 : -1) * (a.placed_at.localeCompare(b.placed_at) || a.id - b.id));
  // Mỗi nút đếm số lệnh sẽ hiện khi chọn nó và giữ nguyên các điều kiện còn lại.
  const facet = (() => {
    const st = { all: 0, open: 0, matched: 0, closed: 0 };
    const sd = { all: 0, buy: 0, sell: 0 };
    for (const o of orders) {
      if (!byRest(o)) continue;
      if (bySide(o)) { st.all += 1; st[statusGroup(o)] += 1; }
      if (byStatus(o)) { sd.all += 1; sd[o.side] += 1; }
    }
    return { st, sd };
  })();
  const filtered = status !== "all" || side !== "all" || q !== "" || from !== "" || to !== "";
  const clear = () => { setStatus("all"); setSide("all"); setQuery(""); setFrom(""); setTo(""); };
  const detail = detailId == null ? null : orders.find((o) => o.id === detailId) ?? null;

  const SortIcon = oldestFirst ? ArrowUp : ArrowDown;
  const sortTime = (
    <button type="button" onClick={() => setOldestFirst(!oldestFirst)}
      className="inline-flex h-9 cursor-pointer items-center gap-1 text-xs text-fg-2 hover:text-pos">
      <span className="hidden @min-[980px]:inline">Thời gian đặt</span>
      <span className="@min-[980px]:hidden">{oldestFirst ? "Cũ nhất" : "Mới nhất"}</span> <SortIcon aria-hidden="true" className="size-3.5" />
    </button>
  );

  return (
    <main className="@container flex min-w-0 flex-col gap-4">
      <div role="group" aria-label="Lọc theo trạng thái" className="grid grid-cols-2 gap-2 @2xl:grid-cols-4 @2xl:gap-3">
        {groups.map(({ id, label, Icon, tone, tile, active }) => (
          <button key={id} type="button" aria-pressed={status === id} onClick={() => setStatus(id)}
            className={cx("flex cursor-pointer flex-col justify-between gap-1 rounded-xl border px-2 py-2 text-left @lg:gap-2 @lg:px-3 @lg:py-3 focus-visible:outline-2 focus-visible:outline-pos @2xl:p-4",
              status === id ? active : "border-line bg-surface hover:border-muted")}>
            <span className="flex w-full items-center justify-between gap-1">
              <span className="flex w-full items-center justify-between gap-1 @lg:block">
                <span className="block text-xs @lg:text-[13px] font-medium text-fg-2">{label}</span>
                <span className={cx("block text-lg font-semibold tabular-nums @lg:text-2xl @2xl:text-3xl", tone)}>{fmtInt(facet.st[id])}</span>
              </span>
              <span className={cx("hidden size-8 shrink-0 place-items-center rounded-lg @lg:grid @2xl:size-10", tile)}>
                <Icon className="size-5" aria-hidden="true" />
              </span>
            </span>
            <span aria-hidden="true" className="flex h-1 w-full overflow-hidden rounded-full bg-line">
              {groups.filter((part) => id === "all" ? part.id !== "all" : part.id === id).map((part) => (
                <span key={part.id} className={part.fill}
                  style={{ width: facet.st.all ? `${100 * facet.st[part.id] / facet.st.all}%` : 0 }} />
              ))}
            </span>
          </button>
        ))}
      </div>
      <Card labelledBy="paper-orders-h">
        <div className="flex flex-wrap items-center gap-2">
          <h2 id="paper-orders-h" className="m-0 text-base font-semibold">Danh sách lệnh</h2>
          <span role="status" className="rounded-md bg-raised px-2 py-1 text-xs text-fg-2 tabular-nums">
            {filtered ? `${fmtInt(shown.length)} / ` : ""}{fmtInt(orders.length)} lệnh{orders.length >= 500 && " gần nhất"}
          </span>
          <ExportLink compact size="sm" className="ml-auto" href={withPaperAccount(PAPER_EXPORT_ORDERS, account)}
            title="Tải mọi lệnh của tài khoản ảo hiện tại, dạng CSV" />
        </div>
        {orders.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 @max-lg:[&>[role=group]]:w-full @max-lg:[&>[role=group]>button]:grow @max-lg:[&>[role=group]>button]:justify-center @max-lg:[&>[role=group]>button]:px-1">
            <SearchInput label="Lọc theo mã" placeholder="Tìm mã cổ phiếu" value={query} onChange={setQuery} mono className="min-w-0 grow basis-32 @max-4xl:order-first @max-lg:basis-1/2" />
            <Segmented label="Lọc theo chiều lệnh" value={side} onChange={setSide} options={[
              { id: "all", label: "Tất cả", count: facet.sd.all },
              { id: "buy", label: "Mua", count: facet.sd.buy, tone: "text-pos" },
              { id: "sell", label: "Bán", count: facet.sd.sell, tone: "text-neg" },
            ]} />
            <div className="grid w-full grid-cols-2 gap-2 @4xl:w-auto">
              <SessionDate label="Từ phiên" value={from} max={to} onChange={setFrom} />
              <SessionDate label="Đến phiên" value={to} min={from} onChange={setTo} />
            </div>
            <button type="button" onClick={clear} disabled={!filtered}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg px-2 @max-4xl:order-first text-[13px] text-fg-2 enabled:hover:bg-raised disabled:cursor-default disabled:text-faint">
              <RotateCcw aria-hidden="true" className="size-3.5" />Bỏ lọc
            </button>
          </div>
        )}
        <p role="alert" className={cx("m-0 min-h-0 text-sm text-neg", !error && "hidden")}>{error}</p>
        {editing && (
          <ModifyOrderDialog order={editing} account={account} onClose={() => setEditing(null)}
            onDone={() => { setEditing(null); setTick((t) => t + 1); }} />
        )}
        {confirming && (
          <CancelOrderDialog order={confirming} busy={busy === confirming.id} error={cancelError}
            onConfirm={() => void cancel(confirming)} onClose={() => setConfirming(null)} />
        )}
        {orders.length === 0 ? (
          <EmptyState title="Chưa có lệnh giả lập nào"
            text="Đặt lệnh đầu tiên ở tab Đặt lệnh. Mọi lệnh của tài khoản ảo này sẽ hiện ở đây, kể cả lệnh đã hủy hay hết hạn." />
        ) : shown.length === 0 ? (
          <EmptyState compact title="Không có lệnh khớp bộ lọc" text="Thử bỏ bớt điều kiện lọc."
            action={<Button variant="ghost" className="mt-1 h-9 px-4" onClick={clear}>Bỏ lọc</Button>} />
        ) : (
          <div className={cx(T_WRAP, styles.list)}>
            <div className="flex items-center justify-between border-t border-line text-xs text-muted @min-[980px]:hidden">
              <span>Giá (nghìn đồng) · KL (cp)</span>{sortTime}
            </div>
            <table className={cx(T_TABLE, styles.table)}>
              <caption className="sr-only">Lệnh giả lập, bấm một dòng để xem chi tiết</caption>
              <thead>
                <tr className={cx(T_HEAD, "bg-sunken")}>
                  <th className={TH}>Mã / Sàn</th>
                  <th className={TH}>Chiều</th>
                  <th className={TH}>Loại</th>
                  <th className={TH} aria-sort={oldestFirst ? "ascending" : "descending"}>{sortTime}</th>
                  <th className={TH_NUM}>Giá đặt</th>
                  <th className={TH_NUM}>KL đặt</th>
                  <th className={TH_NUM}>KL khớp</th>
                  <th className={TH_NUM}>Giá khớp TB</th>
                  <th className={cx(TH, "pl-4")}>Trạng thái</th>
                  <th className={TH}><span className="sr-only">Thao tác</span></th>
                </tr>
              </thead>
              <tbody>
                {shown.map((o) => (
                  <OrderRow key={o.id} o={o} busy={busy === o.id} onOpen={() => setDetailId(o.id)} onCancel={askCancel} onModify={setEditing} />
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="flex flex-wrap items-start justify-between gap-2 border-t border-line pt-3 text-xs text-muted">
          <p className="m-0 flex gap-2"><Info aria-hidden="true" className="size-4 shrink-0" />Phần chưa khớp hết hạn cuối phiên và được mở phong tỏa khoảng 15:10.</p>
          <span className="hidden @min-[980px]:inline">Giá (nghìn đồng) · KL (cp)</span>
        </div>
      </Card>
      <OrderDetailDrawer order={detail} onClose={() => setDetailId(null)} busy={detail != null && busy === detail.id}
        onCancel={askCancel} onModify={(o) => { setDetailId(null); setEditing(o); }} />
    </main>
  );
}

function OrderRow({ o, busy, onOpen, onCancel, onModify }: {
  o: PaperOrder; busy: boolean; onOpen: () => void; onCancel: (o: PaperOrder) => void; onModify: (o: PaperOrder) => void;
}) {
  const sameDay = o.placed_at.slice(0, 10) === o.session_date;
  const pending = o.status === "pending" && !o.canceled_at;
  return (
    <tr tabIndex={0} className={cx(TR_CLICK, "group focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-pos")} aria-label={`Lệnh #${o.id} ${SIDE[o.side]} ${o.symbol}, mở chi tiết`}
      onClick={(e) => { if (!(e.target as HTMLElement).closest("button")) onOpen(); }}
      onKeyDown={(e) => { if ((e.key === "Enter" || e.key === " ") && e.target === e.currentTarget) { e.preventDefault(); onOpen(); } }}>
      <td className={cx(TD, styles.symbol)}>
        <strong className="font-mono text-[15px]">{o.symbol}</strong>
        <span className="block text-xs text-muted">{o.exchange}</span>
        {o.tag_label && <span className="block text-xs text-muted">{o.tag_label}</span>}
      </td>
      <td className={cx(TD, styles.side)}><SideBadge side={o.side} /></td>
      <td className={cx(TD, styles.kind, "text-fg-2")}>{o.kind}</td>
      <td className={cx(TD_MUTED, styles.time, "text-xs tabular-nums")} title={`Phiên áp dụng ${fmtDate(o.session_date)}`}>
        <span className="text-[13px] text-fg-2">{fmtTime(o.placed_at)}</span>{" "}
        <span className={sameDay ? "@min-[980px]:block" : ""}>{fmtDate(o.placed_at)}</span>
        {!sameDay && <span className="block">Phiên {fmtDate(o.session_date)}</span>}
      </td>
      <td className={cx(TD_NUM, styles.price)} data-label="Giá đặt" title={limitNote(o)}>
        {orderPriceText(o)}
        {isConverted(o) && <span className="block font-sans text-xs text-muted">chờ như LO</span>}
      </td>
      <td className={cx(TD_NUM, styles.qty)} data-label="KL đặt">{fmtInt(o.quantity)}</td>
      <td className={cx(TD_NUM, styles.done)} data-label="KL khớp">
        <span className={o.done > 0 ? "text-pos" : "text-muted"}>{fmtInt(o.done)}</span>
        <PriorNote o={o} />
        <MatchedBar o={o} className="mt-1 w-14 bg-raised" />
      </td>
      <td className={cx(TD_NUM, styles.avg)} data-label="Giá khớp TB" title={o.prior_filled > 0 && o.avg_fill_price != null ? "Chỉ tính phần khớp ở lệnh này" : undefined}>{o.avg_fill_price == null ? <span className="text-muted">—</span> : fmtBoardPrice(o.avg_fill_price)}</td>
      <td className={cx(TD, styles.status, "pl-4")}><StatusBadge o={o} withNote /></td>
      <td className={cx(TD, styles.actions, "text-right whitespace-nowrap")}>
        <div className="flex items-center justify-end gap-2">
          {pending && (
            <span className="inline-flex gap-1">
              {o.kind === "LO" && (
                <Button variant="ghost" className="h-8 px-3 text-xs" disabled={busy} onClick={() => onModify(o)}
                  aria-label={`Sửa lệnh ${SIDE[o.side].toLowerCase()} ${o.symbol} #${o.id}`}>Sửa</Button>
              )}
              <Button variant="ghost" className="h-8 px-3 text-xs text-neg" disabled={busy} onClick={() => onCancel(o)}
                aria-label={`Hủy ${SIDE[o.side].toLowerCase()} ${o.symbol} #${o.id}`}>Hủy</Button>
            </span>
          )}
          <ChevronRight aria-hidden="true" className="size-4 text-faint group-hover:text-pos" />
        </div>
      </td>
    </tr>
  );
}
