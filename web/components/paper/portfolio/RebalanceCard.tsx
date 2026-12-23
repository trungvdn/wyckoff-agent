"use client";

// Phần Cân tỷ trọng của tab Danh mục (#85, docs/paper-trading.md#cân-tỷ-trọng): người dùng tự đặt tỷ trọng muốn giữ, server tính lệnh lô 100,
// phí, thuế và tiền còn lại (wyckoff/paper/rebalance.py). Không tự đặt lệnh: từng lệnh mở ở phiếu Đặt lệnh để tự xác nhận.
import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader, cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { getPaperRebalance, planPaperRebalance } from "@/lib/api";
import { fmtBoardPrice, fmtHourMinute, fmtInt, fmtMoney, fmtShare1 } from "@/lib/format";
import type { PaperRebalance, PaperRebalanceRow, PaperSide } from "@/lib/types";
import { Title } from "../assets/parts";
import { LoadError } from "../LoadError";
import { WeightInput } from "./WeightInput";

type Targets = Record<string, number>;
const WAIT_MS = 200;
const COLS = "wide:grid-cols-[84px_72px_minmax(120px,1fr)_84px_minmax(150px,0.8fr)_124px_72px]";
/** Bỏ các mã không còn trong phương án (đã bán hết); không có gì để bỏ thì giữ nguyên đối tượng để không tính lại. */
const keep = (t: Targets, rows: PaperRebalanceRow[]) => {
  const held = new Set(rows.map((r) => r.symbol));
  return Object.keys(t).every((k) => held.has(k)) ? t : Object.fromEntries(Object.entries(t).filter(([k]) => held.has(k)));
};
const same = (a: Targets, b: Targets) => Object.keys(a).length === Object.keys(b).length && Object.entries(a).every(([k, v]) => b[k] === v);

export function RebalanceCard({ account, visit, color, onOrder }: {
  account: string | null;
  /** Tăng mỗi lần quay lại tab hoặc danh mục đổi: tính lại theo giá, lệnh mới */
  visit: number;
  color: Map<string, string>;
  onOrder: (symbol: string, side: PaperSide, price: number, quantity: number) => void;
}) {
  const [plan, setPlan] = useState<PaperRebalance | null>(null);
  const [targets, setTargets] = useState<Targets | null>(null);      // null: chưa tải tỷ trọng đã lưu
  const [planned, setPlanned] = useState<Targets | null>(null);      // tỷ trọng của `plan` đang hiện
  const [error, setError] = useState<"load" | "save" | null>(null);
  const [retry, setRetry] = useState(0);
  const [saving, setSaving] = useState(false);
  const [cap, setCap] = useState<number | null>(null);
  const [typed, setTyped] = useState(0);      // số lớn nhất đã gõ: thanh kéo nới ra để không kẹt ở cuối

  useEffect(() => {
    const ctl = new AbortController();
    const timer = setTimeout(() => {
      (targets ? planPaperRebalance(targets, account, false, ctl.signal) : getPaperRebalance(account, ctl.signal))
        .then((p) => { setPlan(p); setPlanned(keep(targets ?? p.saved, p.rows)); setTargets((t) => keep(t ?? p.saved, p.rows)); setError(null); })
        .catch(() => { if (!ctl.signal.aborted) setError("load"); });
    }, targets ? WAIT_MS : 0);
    return () => { clearTimeout(timer); ctl.abort(); };
  }, [targets, account, visit, retry]);

  const top = useMemo(() => Math.min(100, Math.max(50, Math.ceil(Math.max(typed, ...(plan?.rows ?? []).map((r) => Math.max(r.current_pct ?? 0, plan?.saved[r.symbol] ?? 0))) / 8) * 10)), [plan, typed]);
  if (!plan || !targets) {
    return (
      <Card labelledBy="paper-rebalance-h" className="min-h-[420px] gap-3">
        <Title id="paper-rebalance-h">Đặt tỷ trọng bạn muốn</Title>
        {error ? <LoadError message="Không tải được tỷ trọng." onRetry={() => { setError(null); setRetry((n) => n + 1); }} />
          : <div aria-busy="true" className="flex flex-col gap-3"><Skeleton className="h-10 w-full" /><Skeleton className="h-12 w-full" /><Skeleton className="h-12 w-full" /><Skeleton className="h-12 w-full" /></div>}
      </Card>
    );
  }
  const stale = !planned || !same(targets, planned);
  const dirty = !same(targets, plan.saved);
  const save = () => {
    setSaving(true);
    planPaperRebalance(targets, account, true)
      .then((p) => { setPlan((cur) => (cur ? { ...cur, saved: p.saved } : p)); setError(null); })
      .catch(() => setError("save"))
      .finally(() => setSaving(false));
  };
  const set = (symbol: string, v: number) => setTargets((t) => ({ ...t, [symbol]: v }));
  const open = (r: PaperRebalanceRow) => {
    if (!r.side || r.price == null) return;
    if (dirty) save();      // quay lại sau khi đặt lệnh hoặc tải lại trang vẫn còn tỷ trọng đang làm dở
    onOrder(r.symbol, r.side, r.price, r.quantity);
  };
  const applyCap = () => cap != null && setTargets((t) => {
    const next = { ...t };
    for (const r of plan.rows) if ((next[r.symbol] ?? r.current_pct ?? 0) > cap) next[r.symbol] = cap;
    return next;
  });
  const next = plan.rows.find((r) => r.side === "sell") ?? plan.rows.find((r) => r.side === "buy");
  const ready = plan.ok && !stale && !error;
  return (
    <Card labelledBy="paper-rebalance-h" className="gap-3">
      <CardHeader>
        <div className="min-w-0">
          <Title id="paper-rebalance-h" help="Tỷ trọng tính trên tổng tài sản. Lệnh làm tròn theo lô 100 cổ phiếu, lệnh đang chờ khớp được tính như đã khớp. Mã bạn không chỉnh thì giữ nguyên.">Đặt tỷ trọng bạn muốn</Title>
          <p className="m-0 text-sm text-muted">Phần còn lại là tiền mặt. Tính theo giá lúc <span className="tabular-nums">{fmtHourMinute(plan.as_of)}</span>.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="paper-cap" className="text-sm text-muted">Tối đa mỗi mã</label>
          <WeightInput id="paper-cap" value={cap} onCommit={setCap} className="w-20" />
          <SmallButton onClick={applyCap} disabled={cap == null}>Áp dụng</SmallButton>
          <SmallButton onClick={() => setTargets({})} disabled={Object.keys(targets).length === 0}>Về như hiện tại</SmallButton>
        </div>
      </CardHeader>
      {error && <LoadError message={error === "save" ? "Chưa lưu được tỷ trọng." : "Chưa tính lại được lệnh. Số bên dưới là của lần tính trước."}
        onRetry={() => { if (error === "save") save(); else { setError(null); setRetry((n) => n + 1); } }} />}
      <div>
        <div aria-hidden="true" className={cx("hidden items-center gap-x-4 border-b border-line pb-2 text-right text-xs text-muted wide:grid", COLS)}>
          <span className="text-left">Mã</span><span>Hiện tại</span><span className="text-left">Muốn giữ</span><span /><span>Lệnh cần đặt</span><span>Giá trị</span><span>Sau lệnh</span>
        </div>
        <ul className="m-0 list-none p-0">
          {plan.rows.map((r) => {
            const value = targets[r.symbol] ?? r.current_pct ?? 0;
            return (
              <li key={r.symbol} className={cx("grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5 border-b border-line py-3 wide:min-h-[66px] wide:gap-y-0 wide:py-2", COLS)}>
                <span className="flex items-center gap-2 text-[15px] font-semibold text-fg">
                  <span aria-hidden="true" className={cx("h-5 w-1 flex-none rounded-full", color.get(r.symbol) ?? "bg-faint")} />{r.symbol}
                  <span className="text-[13px] font-normal text-muted tabular-nums wide:hidden">hiện tại {fmtShare1(r.current_pct)}</span>
                </span>
                <span className="hidden text-right font-mono text-sm text-muted tabular-nums wide:block"><span className="sr-only">Hiện tại </span>{fmtShare1(r.current_pct)}</span>
                <input type="range" min={0} max={top} step={0.5} value={Math.min(top, value)} aria-label={`Tỷ trọng muốn giữ của ${r.symbol}`} aria-valuetext={fmtShare1(value)}
                  onChange={(e) => set(r.symbol, Number(e.target.value))} style={{ "--fill": `${(Math.min(top, value) / top) * 100}%` } as React.CSSProperties}
                  className="weight-range max-wide:order-1 max-wide:col-span-2" />
                <WeightInput value={value} onCommit={(v) => { set(r.symbol, v); setTyped((n) => Math.max(n, v)); }} label={`Tỷ trọng muốn giữ của ${r.symbol}, phần trăm`} className="w-[84px]" />
                <span className={cx("min-w-0 text-sm transition-opacity max-wide:order-2 wide:text-right", stale && "opacity-60")}>
                  <OrderText r={r} ready={ready} onOpen={() => open(r)} />
                </span>
                <span className={cx("hidden text-right font-mono text-sm text-fg tabular-nums wide:block", stale && "opacity-60")}><span className="sr-only">Giá trị lệnh </span>{r.quantity ? fmtMoney(r.value) : "—"}</span>
                <span className={cx("text-right font-mono text-sm text-fg-2 tabular-nums max-wide:order-3", stale && "opacity-60")}><span className="font-sans text-[13px] text-muted wide:sr-only">sau lệnh </span>{fmtShare1(r.after_pct)}</span>
              </li>
            );
          })}
        </ul>
      </div>
      <dl className={cx("m-0 grid grid-cols-2 gap-x-6 gap-y-3 transition-opacity md:grid-cols-4", stale && "opacity-60")}>
        <Sum label="Tổng bán" value={fmtMoney(plan.sell_vnd)} /><Sum label="Tổng mua" value={fmtMoney(plan.buy_vnd)} />
        <Sum label="Phí và thuế" value={fmtMoney(plan.cost_vnd)} />
        <Sum label="Tiền mặt sau lệnh" value={fmtMoney(plan.cash_after)} tone={plan.ok ? undefined : "text-neg"} />
      </dl>
      {plan.repay_vnd > 0 && <p className="m-0 text-sm text-muted tabular-nums">Tiền bán trả nợ Margin trước: {fmtMoney(plan.repay_vnd)}. Tiền mặt sau lệnh đã trừ khoản này.</p>}
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-line pt-4">
        <p role="status" className={cx("m-0 max-w-[62ch] flex-1 basis-72 text-sm min-h-10", plan.ok ? "text-muted" : "text-neg")}>
          {!plan.ok ? `Phương án thiếu ${fmtMoney(-plan.cash_after)}. Giảm tỷ trọng của một mã.`
            : plan.orders === 0 ? "Kéo thanh hoặc nhập tỷ trọng của một mã để xem lệnh cần đặt."
              : plan.wait_sell ? "Lệnh mua cần tiền từ lệnh bán, nên lệnh bán phải khớp trước. Bạn tự xác nhận từng lệnh ở phiếu Đặt lệnh."
                : "Lệnh mở lần lượt ở phiếu Đặt lệnh, lệnh bán trước. Bạn tự xác nhận từng lệnh."}
        </p>
        <div className="flex gap-2 max-sm:w-full">
          <Button variant="ghost" onClick={save} disabled={!dirty || saving} className="min-w-[132px] max-sm:flex-1 max-sm:px-2 disabled:cursor-default">{saving ? "Đang lưu…" : dirty ? "Lưu tỷ trọng" : "Đã lưu"}</Button>
          <Button onClick={() => next && open(next)} disabled={!ready || !next} className="min-w-[142px] max-sm:flex-1 max-sm:px-2 disabled:cursor-default">{plan.orders ? `Xem lại ${fmtInt(plan.orders)} lệnh` : "Xem lại lệnh"}</Button>
        </div>
      </div>
    </Card>
  );
}

const IDLE: Record<Exclude<PaperRebalanceRow["status"], "order">, string> = {
  none: "Giữ nguyên", small: "Chênh chưa đủ 1 lô", not_arrived: "Chưa có cổ phiếu bán được", no_price: "Chưa có giá",
};

function OrderText({ r, ready, onOpen }: { r: PaperRebalanceRow; ready: boolean; onOpen: () => void }) {
  const note = r.limited ? "Phần còn lại chưa bán được" : r.waiting ? `Đang chờ ${r.waiting > 0 ? "mua" : "bán"} ${fmtInt(Math.abs(r.waiting))} cp` : null;
  const text = r.side ? `${r.side === "buy" ? "Mua" : "Bán"} ${fmtInt(r.quantity)} cp` : r.status === "order" ? "" : IDLE[r.status];
  return (
    <>
      {r.side ? (
        <button type="button" disabled={!ready} onClick={onOpen} aria-label={`${text} ${r.symbol}, mở phiếu Đặt lệnh`} title={`Mở phiếu Đặt lệnh, giá ${fmtBoardPrice(r.price)}`}
          className={cx("min-h-8 max-sm:min-h-10 cursor-pointer rounded font-semibold whitespace-nowrap tabular-nums underline decoration-line-strong underline-offset-4 hover:decoration-current focus-visible:outline-2 focus-visible:outline-pos disabled:cursor-default disabled:no-underline disabled:opacity-60", r.side === "buy" ? "text-pos" : "text-neg")}>{text}</button>
      ) : <span className="inline-flex min-h-8 items-center max-sm:min-h-10 text-muted">{text}</span>}
      {note && <span className="block text-xs text-muted tabular-nums">{note}</span>}
    </>
  );
}

function SmallButton({ children, ...rest }: { children: string; onClick: () => void; disabled?: boolean }) {
  return <button type="button" {...rest} className="h-10 cursor-pointer rounded-lg border border-line-strong px-3 text-[13px] font-semibold whitespace-nowrap text-fg transition-colors hover:enabled:border-muted focus-visible:outline-2 focus-visible:outline-pos disabled:cursor-default disabled:opacity-50 sm:h-9">{children}</button>;
}

function Sum({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return <div className="min-w-0"><dt className="text-[13px] text-muted">{label}</dt><dd className={cx("m-0 font-mono text-base font-semibold whitespace-nowrap tabular-nums", tone ?? "text-fg")}>{value}</dd></div>;
}
