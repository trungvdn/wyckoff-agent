"use client";

// Tab Sổ lệnh của Đầu tư giả lập (#85): mọi lệnh của tài khoản ảo hiện tại (tối đa 500 lệnh gần nhất API trả), số lệnh
// theo trạng thái, lọc theo trạng thái, chiều, mã, ngày phiên ngay trên trình duyệt; bấm một dòng mở ngăn chi tiết.
import { useEffect, useMemo, useRef, useState } from "react";
import { ExportLink } from "@/components/forward/ForwardTestView";
import { errMessage } from "@/components/portfolio/OrderTicket";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader, Eyebrow, cx } from "@/components/ui/Card";
import { PAPER_EXPORT_ORDERS, cancelPaperOrder, getPaperOrders, withPaperAccount } from "@/lib/api";
import { fmtBoardPrice, fmtDate, fmtInt, fmtTime } from "@/lib/format";
import { rememberPaperTab } from "@/lib/paperTabCache";
import type { PaperOrder } from "@/lib/types";
import { SIDE } from "./labels";
import { CancelOrderDialog } from "./CancelOrder";
import { ModifyOrderDialog } from "./ModifyOrder";
import { OrderDetailDrawer } from "./OrderDetail";
import { usePaperAccount } from "./PaperAccount";
import { usePaperTabActivated } from "./PaperTabShell";
import { SideBadge, StatusBadge } from "./ui/Badges";
import { EmptyState } from "./ui/EmptyState";
import { FIELD, Field, SearchInput, Segmented, Toolbar } from "./ui/Filters";
import { KpiCard, KpiGrid } from "./ui/Kpi";
import { T_HEAD, T_TABLE, T_WRAP, TD, TD_MUTED, TD_NUM, TH, TH_NUM, TR_CLICK } from "./ui/table";

type StatusFilter = "all" | "open" | "matched" | "closed";
type SideFilter = "all" | "buy" | "sell";

/** Nhóm trạng thái của bộ lọc: chờ khớp (cả lệnh chờ hủy, đã sửa chờ chốt), có khớp, hủy hoặc hết hạn không khớp. */
function statusGroup(o: PaperOrder): Exclude<StatusFilter, "all"> {
  if (o.status === "pending") return "open";
  if (o.status === "filled" || o.status === "partial") return "matched";
  return "closed";
}

/** `embedded`: đặt trong tab con của trang Đặt lệnh (đã có <main>), dùng <div>. */
export function PaperOrdersView({ initial, embedded = false }: { initial: PaperOrder[]; embedded?: boolean }) {
  const Root = embedded ? "div" : "main";
  const account = usePaperAccount();
  const [orders, setOrders] = useState(initial);
  const [busy, setBusy] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<PaperOrder | null>(null);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const [status, setStatus] = useState<StatusFilter>("all");
  const [side, setSide] = useState<SideFilter>("all");
  const [query, setQuery] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [detailId, setDetailId] = useState<number | null>(null);
  const [editing, setEditing] = useState<PaperOrder | null>(null);
  // Bản cho loading.tsx khi quay lại tab (lib/paperTabCache.ts): luôn là danh sách đầy đủ, lọc chỉ ở trình duyệt
  useEffect(() => { rememberPaperTab("orders", account, orders); }, [orders, account]);

  // Quay lại tab (PaperTabShell giữ sống) thì tải lại; lần đầu đã có dữ liệu từ server, đổi tài khoản thì tải lại
  usePaperTabActivated("orders", () => setTick((t) => t + 1));
  const loaded = useRef({ tick, account });
  useEffect(() => {
    const l = loaded.current;
    if (l.tick === tick && l.account === account) return;
    loaded.current = { tick, account };
    const ctrl = new AbortController();
    getPaperOrders("all", ctrl.signal, account).then((r) => { setOrders(r.orders); setError(null); }).catch((err: unknown) => {
      if (!(err instanceof Error && err.name === "AbortError")) setError(errMessage(err, "Không tải được sổ lệnh.").message);
    });
    return () => ctrl.abort();
  }, [tick, account]);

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

  const counts = useMemo(() => {
    const c = { all: orders.length, open: 0, matched: 0, closed: 0 };
    for (const o of orders) c[statusGroup(o)] += 1;
    return c;
  }, [orders]);
  const q = query.trim().toUpperCase();
  const byStatus = (o: PaperOrder) => status === "all" || statusGroup(o) === status;
  const bySide = (o: PaperOrder) => side === "all" || o.side === side;
  const byRest = (o: PaperOrder) => (!q || o.symbol.includes(q)) && (!from || o.session_date >= from) && (!to || o.session_date <= to);
  const shown = orders.filter((o) => byStatus(o) && bySide(o) && byRest(o));
  // Số trên từng chip lọc: số lệnh sẽ hiện nếu bấm chip đó, giữ nguyên các bộ lọc còn lại (chiều, mã, ngày với chip trạng
  // thái; trạng thái, mã, ngày với chip chiều). Bốn thẻ phía trên vẫn là tổng của cả tài khoản.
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

  return (
    <Root className="flex flex-col gap-4 sm:gap-5">
      <KpiGrid label="Số lệnh theo trạng thái">
        <KpiCard label="Tổng số lệnh" value={fmtInt(counts.all)} sub={counts.all >= 500 ? "500 lệnh gần nhất" : "Mọi lệnh của tài khoản"} />
        <KpiCard label="Chờ khớp" value={fmtInt(counts.open)} tone="text-ref" sub="Hết hiệu lực cuối phiên" />
        <KpiCard label="Đã khớp" value={fmtInt(counts.matched)} tone="text-pos" sub="Khớp hết hoặc một phần" />
        <KpiCard label="Hủy, hết hạn" value={fmtInt(counts.closed)} tone="text-muted" sub="Không khớp cổ phiếu nào" />
      </KpiGrid>
      <Card labelledBy="paper-orders-h">
        <CardHeader>
          <Eyebrow id="paper-orders-h">Sổ lệnh giả lập</Eyebrow>
          <ExportLink compact size="sm" href={withPaperAccount(PAPER_EXPORT_ORDERS, account)} title="Tải mọi lệnh của tài khoản ảo hiện tại, dạng CSV" />
        </CardHeader>
        {orders.length > 0 && (
          <Toolbar>
            <Segmented label="Lọc theo trạng thái" value={status} onChange={setStatus} options={[
              { id: "all", label: "Tất cả", count: facet.st.all, tone: "text-fg" },
              { id: "open", label: "Chờ khớp", count: facet.st.open, tone: "text-ref" },
              { id: "matched", label: "Đã khớp", count: facet.st.matched, tone: "text-pos" },
              { id: "closed", label: "Hủy, hết hạn", count: facet.st.closed, tone: "text-muted" },
            ]} />
            <Segmented label="Lọc theo chiều lệnh" value={side} onChange={setSide} options={[
              { id: "all", label: "Mua và bán", count: facet.sd.all },
              { id: "buy", label: "Mua", count: facet.sd.buy, tone: "text-pos" },
              { id: "sell", label: "Bán", count: facet.sd.sell, tone: "text-neg" },
            ]} />
            <SearchInput label="Lọc theo mã" placeholder="Tìm mã" value={query} onChange={setQuery} mono className="w-36" />
            <div className="flex items-end gap-2">
              <Field label="Phiên từ" htmlFor="paper-orders-from">
                <input id="paper-orders-from" type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} className={FIELD} />
              </Field>
              <Field label="đến" htmlFor="paper-orders-to">
                <input id="paper-orders-to" type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} className={FIELD} />
              </Field>
            </div>
            <button type="button" onClick={clear} disabled={!filtered}
              className="h-9 cursor-pointer rounded-lg px-2 text-sm text-muted hover:text-fg disabled:hidden">Bỏ lọc</button>
          </Toolbar>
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
          <div className={T_WRAP}>
            <table className={cx(T_TABLE, "min-w-[860px]")}>
              <caption className="sr-only">Lệnh giả lập, bấm một dòng để xem chi tiết</caption>
              <thead>
                <tr className={T_HEAD}>
                  <th className={TH}>Thời gian đặt</th>
                  <th className={TH}>Mã</th>
                  <th className={TH}>Chiều</th>
                  <th className={TH}>Loại</th>
                  <th className={TH_NUM}>Giá đặt</th>
                  <th className={TH_NUM}>KL đặt</th>
                  <th className={TH_NUM}>Đã khớp</th>
                  <th className={TH_NUM}>Giá khớp TB</th>
                  <th className={TH}>Trạng thái</th>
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
        <p className="m-0 text-xs text-muted">Lệnh là lệnh trong ngày: phần chưa khớp hết hạn cuối phiên và được mở phong tỏa sau khi khớp (khoảng 15:10).</p>
      </Card>
      <OrderDetailDrawer order={detail} onClose={() => setDetailId(null)} busy={detail != null && busy === detail.id}
        onCancel={askCancel} onModify={(o) => { setDetailId(null); setEditing(o); }} />
    </Root>
  );
}

function OrderRow({ o, busy, onOpen, onCancel, onModify }: {
  o: PaperOrder; busy: boolean; onOpen: () => void; onCancel: (o: PaperOrder) => void; onModify: (o: PaperOrder) => void;
}) {
  const pending = o.status === "pending" && !o.canceled_at;
  const pct = o.quantity ? Math.min(100, (o.filled / o.quantity) * 100) : 0;
  return (
    <tr tabIndex={0} className={TR_CLICK} aria-label={`Lệnh #${o.id} ${SIDE[o.side]} ${o.symbol}, mở chi tiết`}
      onClick={(e) => { if (!(e.target as HTMLElement).closest("button")) onOpen(); }}
      onKeyDown={(e) => { if ((e.key === "Enter" || e.key === " ") && e.target === e.currentTarget) { e.preventDefault(); onOpen(); } }}>
      <td className={cx(TD_MUTED, "font-mono text-[13px] tabular-nums")}>
        <span className="text-fg-2">{fmtTime(o.placed_at).slice(0, 5)}</span> · {fmtDate(o.session_date)}
      </td>
      <td className={cx(TD, "font-mono font-semibold")}>
        {o.symbol}
        {o.tag_label && <span className="block font-sans text-xs font-normal text-muted">{o.tag_label}</span>}
      </td>
      <td className={TD}><SideBadge side={o.side} /></td>
      <td className={cx(TD, "text-fg-2")}>{o.kind}</td>
      <td className={TD_NUM}>{o.price == null ? o.kind : fmtBoardPrice(o.price)}</td>
      <td className={TD_NUM}>{fmtInt(o.quantity)}</td>
      <td className={TD_NUM}>
        <span className={o.filled > 0 ? "text-pos" : "text-muted"}>{fmtInt(o.filled)}</span>
        <span aria-hidden="true" className="mt-1 ml-auto block h-1 w-14 overflow-hidden rounded-full bg-raised">
          <span className="block h-full rounded-full bg-pos" style={{ width: `${pct}%` }} />
        </span>
      </td>
      <td className={TD_NUM}>{o.avg_fill_price == null ? <span className="text-muted">—</span> : fmtBoardPrice(o.avg_fill_price)}</td>
      <td className={TD}><StatusBadge o={o} withNote /></td>
      <td className={cx(TD, "text-right whitespace-nowrap")}>
        {pending && (
          <span className="inline-flex gap-1">
            {o.edit_session_closed ? (
              <span className="self-center px-1 text-xs text-muted" title="Phiên áp dụng đã đóng, không thể sửa lệnh.">Đã khóa sửa</span>
            ) : o.kind === "LO" && (
              <Button variant="ghost" className="h-8 px-3 text-xs" disabled={busy} onClick={() => onModify(o)}
                aria-label={`Sửa lệnh ${SIDE[o.side].toLowerCase()} ${o.symbol} #${o.id}`}>Sửa</Button>
            )}
            <Button variant="ghost" className="h-8 px-3 text-xs" disabled={busy} onClick={() => onCancel(o)}
              aria-label={`Hủy ${SIDE[o.side].toLowerCase()} ${o.symbol} #${o.id}`}>Hủy</Button>
          </span>
        )}
      </td>
    </tr>
  );
}
