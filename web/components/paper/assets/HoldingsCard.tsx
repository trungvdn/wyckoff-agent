"use client";

// Cổ phiếu đang nắm giữ: giá, giá vốn, giá trị, tỷ trọng, lãi lỗ tạm tính và trong phiên từ /api/paper (cùng nguồn với
// Danh mục ở tab Đặt lệnh), nét giá 30 phiên từ /api/paper/sparks. Bấm tên cột để sắp xếp, bấm một dòng mở ngăn chi tiết,
// có nút sang Đặt lệnh của mã. Điện thoại chỉ giữ ba cột chính, không cuộn ngang; số còn lại ở ngăn chi tiết.
import { ChevronDown, ChevronUp } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader, cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { getPaper, getPaperSparks } from "@/lib/api";
import { fmtBoardPrice, fmtDateTime, fmtInt, fmtMoney, fmtPct2, fmtPnl, fmtWeight } from "@/lib/format";
import type { PaperAssets, PaperOverview, PaperPosition } from "@/lib/types";
import { LoadError } from "../LoadError";
import { PRICE_STATE_CLS, pnlTone } from "../labels";
import { usePaperAccount } from "../PaperAccount";
import { useSendToOrder } from "../PaperTabShell";
import { DetailList, Drawer } from "../ui/Drawer";
import { EmptyState } from "../ui/EmptyState";
import { Title } from "./parts";

type SortKey = "symbol" | "quantity" | "price" | "value" | "unrealized" | "day";
const VALUE: Record<SortKey, (p: PaperPosition) => string | number | null> = {
  symbol: (p) => p.symbol,
  quantity: (p) => p.quantity + p.pending,
  price: (p) => p.price,
  value: (p) => p.market_value,
  unrealized: (p) => p.unrealized_vnd,
  day: (p) => p.day_pnl_vnd,
};
const COLUMNS: { key: SortKey | null; label: string; cls?: string }[] = [
  { key: "symbol", label: "Mã" },
  { key: null, label: "30 phiên", cls: "max-lg:hidden" },
  { key: "quantity", label: "Khối lượng", cls: "max-md:hidden" },
  { key: "price", label: "Giá / giá vốn", cls: "max-md:hidden" },
  { key: "value", label: "Giá trị" },
  { key: null, label: "Tỷ trọng", cls: "max-lg:hidden" },
  { key: "unrealized", label: "Lãi lỗ tạm tính" },
  { key: "day", label: "Phiên này", cls: "max-md:hidden" },
];
const SPARK_SESSIONS = 30;
const TD = "border-t border-line py-2.5 pl-3 text-right font-mono whitespace-nowrap tabular-nums";

function Spark({ v }: { v: number[] | undefined }) {
  const line = v?.slice(-SPARK_SESSIONS) ?? [];
  if (line.length < 2) return <span className="block h-7" />;
  const lo = Math.min(...line), span = Math.max(...line) - lo || 1;
  return (
    <svg aria-hidden="true" viewBox="0 0 96 28" className="ml-auto h-7 w-24 text-muted">
      <polyline fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round"
        points={line.map((x, i) => `${2 + (i / (line.length - 1)) * 90},${25 - ((x - lo) / span) * 22}`).join(" ")} />
      <circle cx="92" cy={25 - ((line[line.length - 1] - lo) / span) * 22} r="2.5" className="fill-fg" />
    </svg>
  );
}

export function HoldingsCard({ holdings, tick }: { holdings: PaperAssets["allocation"]["holdings"]; tick: number }) {
  const account = usePaperAccount();
  const sendToOrder = useSendToOrder();
  const [state, setState] = useState<{ data: PaperOverview | null; account: string | null; error: boolean }>({ data: null, account, error: false });
  const [attempt, setAttempt] = useState(0);
  const [open, setOpen] = useState<string | null>(null);
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: "value", desc: true });
  const [sparks, setSparks] = useState<Record<string, number[]>>({});
  useEffect(() => {
    const ctl = new AbortController();
    getPaper(ctl.signal, account)
      .then((data) => setState({ data, account, error: false }))
      .catch(() => { if (!ctl.signal.aborted) setState((s) => ({ ...s, error: true })); });
    return () => ctl.abort();
  }, [account, tick, attempt]);
  const data = state.data;
  const rows = useMemo(() => {
    const get = VALUE[sort.key];
    return data?.positions.filter((p) => p.quantity > 0 || p.pending > 0).sort((a, b) => {
      const x = get(a), y = get(b);
      if (x == null || y == null) return x === y ? 0 : x == null ? 1 : -1;   // thiếu số luôn nằm cuối
      const c = typeof x === "string" ? x.localeCompare(String(y)) : x - Number(y);
      return sort.desc ? -c : c;
    }) ?? null;
  }, [data, sort]);
  const symbols = data?.positions.filter((p) => p.quantity > 0 || p.pending > 0).map((p) => p.symbol).sort().join(",") ?? "";
  // Lỗi thì chỉ thiếu nét giá, số vẫn đủ
  useEffect(() => {
    if (!symbols) return;
    const ctl = new AbortController();
    getPaperSparks(symbols.split(","), ctl.signal).then((r) => setSparks(r.sparks)).catch(() => undefined);
    return () => ctl.abort();
  }, [symbols]);
  const info = new Map(holdings.map((h) => [h.symbol, h]));
  const pos = open ? rows?.find((p) => p.symbol === open) ?? null : null;
  return (
    <Card labelledBy="paper-assets-holdings-h" className="gap-4">
      <CardHeader>
        <Title id="paper-assets-holdings-h">Cổ phiếu đang nắm giữ</Title>
        {rows && rows.length > 0 && <span className="text-[13px] text-muted">Bấm tên cột để sắp xếp, bấm một dòng để xem chi tiết</span>}
      </CardHeader>
      {state.error && <LoadError message={data ? "Chưa cập nhật được danh mục, đang hiện số cũ." : "Không tải được danh mục."} onRetry={() => setAttempt((n) => n + 1)} />}
      {rows == null || !data ? (
        !state.error && <div aria-busy="true" className="flex flex-col gap-2">{(holdings.length ? holdings : [0, 1, 2]).map((_, i) => <Skeleton key={i} className="h-14" />)}</div>
      ) : rows.length === 0 ? (
        <EmptyState compact title="Chưa nắm giữ cổ phiếu nào" text="Mua ở tab Đặt lệnh hoặc bấm một mã ở Bảng giá. Cổ phiếu chờ về T+2 cũng hiện ở đây." />
      ) : (
        <table className={cx("w-full border-separate border-spacing-0 text-sm transition-opacity", state.account !== account && "opacity-60")}>
          <caption className="sr-only">Cổ phiếu đang nắm giữ</caption>
          <thead>
            <tr className="text-xs text-muted">
              {COLUMNS.map((c, i) => {
                const on = c.key === sort.key;
                return (
                  <th key={c.label} scope="col" aria-sort={on ? (sort.desc ? "descending" : "ascending") : undefined}
                    className={cx("pb-1 font-medium whitespace-nowrap", i ? "pl-3 text-right" : "text-left", c.cls)}>
                    {c.key ? (
                      <button type="button" onClick={() => setSort(on ? { key: sort.key, desc: !sort.desc } : { key: c.key!, desc: c.key !== "symbol" })}
                        className={cx("inline-flex min-h-8 max-sm:min-h-10 cursor-pointer items-center gap-0.5 rounded hover:text-fg focus-visible:outline-2 focus-visible:outline-pos", on && "font-semibold text-fg")}>
                        {c.label}{on && (sort.desc ? <ChevronDown aria-hidden="true" className="size-3" /> : <ChevronUp aria-hidden="true" className="size-3" />)}
                      </button>
                    ) : c.label}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => {
              const h = info.get(p.symbol);
              return (
                <tr key={p.symbol} onClick={() => setOpen(p.symbol)} className="cursor-pointer transition-colors hover:bg-raised/50">
                  <td className="border-t border-line py-2.5">
                    <button type="button" aria-label={`${p.symbol}, mở chi tiết vị thế`} onClick={(e) => { e.stopPropagation(); setOpen(p.symbol); }}
                      className="block cursor-pointer rounded text-[15px] font-semibold text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pos">{p.symbol}</button>
                    <span className="block text-xs text-muted tabular-nums sm:hidden">{fmtInt(p.quantity + p.pending)} CP</span>
                    {h?.name && <span className="line-clamp-1 max-w-56 text-xs text-muted max-sm:hidden">{h.name}</span>}
                  </td>
                  <td className={cx(TD, "max-lg:hidden")}><Spark v={sparks[p.symbol]} /></td>
                  <td className={cx(TD, "max-md:hidden")}>
                    {fmtInt(p.quantity)}
                    {p.pending > 0 && <span className="block text-xs text-muted">{fmtInt(p.pending)} chờ về</span>}
                  </td>
                  <td className={cx(TD, "max-md:hidden")}>
                    <span className={p.price_state ? PRICE_STATE_CLS[p.price_state] : "text-fg"}>{fmtBoardPrice(p.price)}</span>
                    <span className="block text-xs text-muted">vốn {fmtBoardPrice(p.avg_cost)}</span>
                  </td>
                  <td className={cx(TD, "text-fg")}>{fmtMoney(p.market_value)}</td>
                  <td className={cx(TD, "text-fg-2 max-lg:hidden")}>
                    {fmtWeight(h?.pct)}
                    <span aria-hidden="true" className="mt-1.5 ml-auto block h-1.5 w-[72px] overflow-hidden rounded-full bg-raised">
                      <span className="block h-full rounded-full bg-alloc-stock" style={{ width: `${Math.min(100, h?.pct ?? 0)}%` }} />
                    </span>
                  </td>
                  <Pnl vnd={p.unrealized_vnd} pct={p.unrealized_pct} />
                  <Pnl vnd={p.day_pnl_vnd} pct={p.day_pnl_pct} cls="max-md:hidden" />
                </tr>
              );
            })}
          </tbody>
          <tfoot className="font-semibold">
            <tr>
              <td className="border-t border-line-strong py-2.5 text-fg">Tổng</td>
              <td className={cx(TD, "border-line-strong max-lg:hidden")} />
              <td className={cx(TD, "border-line-strong max-md:hidden")} />
              <td className={cx(TD, "border-line-strong max-md:hidden")} />
              <td className={cx(TD, "border-line-strong text-fg")}>{fmtMoney(data.stock_value)}</td>
              <td className={cx(TD, "border-line-strong max-lg:hidden")} />
              <Pnl vnd={data.unrealized_vnd} pct={data.unrealized_pct} cls="border-line-strong" />
              <Pnl vnd={data.day_pnl_vnd} pct={null} cls="border-line-strong max-md:hidden" />
            </tr>
          </tfoot>
        </table>
      )}
      <PositionDrawer pos={pos} weight={pos ? info.get(pos.symbol)?.pct ?? null : null} onClose={() => setOpen(null)}
        onOrder={(symbol, side) => { setOpen(null); sendToOrder(symbol, side); }} />
    </Card>
  );
}

function Pnl({ vnd, pct, cls }: { vnd: number | null; pct: number | null; cls?: string }) {
  return (
    <td className={cx(TD, vnd == null ? "text-muted" : pnlTone(vnd), cls)}>
      {fmtMoney(vnd, true)}
      {pct != null && <span className="block text-xs">{fmtPct2(pct)}</span>}
    </td>
  );
}

function PositionDrawer({ pos, weight, onClose, onOrder }: {
  pos: PaperPosition | null; weight: number | null; onClose: () => void; onOrder: (symbol: string, side: "buy" | "sell") => void;
}) {
  return (
    <Drawer open={pos != null} onClose={onClose} title={pos ? `Vị thế ${pos.symbol}` : ""}
      subtitle={pos && (pos.price_at ? `Giá lúc ${fmtDateTime(pos.price_at)}` : "Giá đóng cửa gần nhất")}
      footer={pos && (
        <>
          <Button variant="ghost" className="h-9 px-4" onClick={() => onOrder(pos.symbol, "sell")}>Đặt lệnh Bán</Button>
          <Button className="h-9 px-4" onClick={() => onOrder(pos.symbol, "buy")}>Đặt lệnh Mua</Button>
        </>
      )}>
      {pos && (
        <>
          <DetailList title="Khối lượng" rows={[
            { label: "Đã về tài khoản", value: fmtInt(pos.quantity) },
            { label: "Khả dụng để bán", value: fmtInt(pos.available) },
            { label: "Chờ về (T+2)", value: fmtInt(pos.pending) },
            { label: "Phong tỏa lệnh bán", value: fmtInt(pos.locked) },
          ]} />
          <DetailList title="Giá và giá trị" rows={[
            { label: "Giá vốn bình quân", value: fmtBoardPrice(pos.avg_cost) },
            { label: "Giá hiện tại", value: fmtBoardPrice(pos.price), tone: pos.price_state ? PRICE_STATE_CLS[pos.price_state] : undefined },
            { label: "Tham chiếu · Trần · Sàn", value: (
              <span><span className="text-ref">{fmtBoardPrice(pos.ref)}</span> · <span className="text-ceiling">{fmtBoardPrice(pos.ceiling)}</span> · <span className="text-floor">{fmtBoardPrice(pos.floor)}</span></span>
            ) },
            { label: "Tiền vốn", value: fmtMoney(pos.cost_vnd) },
            { label: "Giá trị thị trường", value: fmtMoney(pos.market_value), strong: true },
            { label: "Tỷ trọng trong tài sản", value: fmtWeight(weight) },
            ...(pos.margin_debt ? [{ label: "Dư nợ Margin", value: fmtMoney(-pos.margin_debt), tone: "text-neg" }] : []),
          ]} />
          <DetailList title="Lãi lỗ" rows={[
            { label: "Tạm tính", value: fmtPnl(pos.unrealized_vnd, pos.unrealized_pct), tone: pnlTone(pos.unrealized_vnd) },
            { label: "Đã chốt của mã", value: fmtPnl(pos.realized_vnd, pos.realized_pct), tone: pos.realized_vnd === 0 ? "text-fg" : pnlTone(pos.realized_vnd) },
            { label: "Trong phiên", value: pos.day_pnl_vnd == null ? "—" : fmtPnl(pos.day_pnl_vnd, pos.day_pnl_pct), tone: pnlTone(pos.day_pnl_vnd) },
          ]} />
          {pos.rule_count > 0 && <p className="m-0 text-xs text-muted">Mã có {fmtInt(pos.rule_count)} quy tắc bán. Xem và sửa ở Danh mục của tab Đặt lệnh.</p>}
        </>
      )}
    </Drawer>
  );
}
