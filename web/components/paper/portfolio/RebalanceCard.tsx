"use client";

// Phần Cân tỷ trọng của tab Danh mục (#85, docs/paper-trading.md#cân-tỷ-trọng): người dùng tự đặt tỷ trọng mục tiêu, server tính lệnh lô 100,
// phí, thuế và tiền còn lại (wyckoff/paper/rebalance.py). Không tự đặt lệnh: hộp Xem lại liệt kê từng lệnh, mỗi lệnh mở ở phiếu Đặt lệnh.
import { RotateCcw } from "lucide-react";
import { useEffect, useState, type CSSProperties } from "react";
import { cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { getPaperRebalance, planPaperRebalance } from "@/lib/api";
import { fmtBoardPrice, fmtInt, fmtMoney, fmtShare1 } from "@/lib/format";
import type { PaperRebalance, PaperRebalanceRow, PaperSide } from "@/lib/types";
import { LoadError } from "../LoadError";
import { PRIVATE } from "./chrome";
import { BOX, BTN, BTN_MAIN, Dot, Heading, Line, LINK_BTN, Modal, PAD, Panel, SPLIT } from "./parts";
import { WeightInput } from "./WeightInput";

type Targets = Record<string, number>;
const WAIT_MS = 200;
const COLS = "grid-cols-[52px_48px_minmax(0,1fr)_84px] gap-x-2 sm:grid-cols-[78px_60px_minmax(0,1fr)_88px_126px] sm:gap-x-3.5";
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
  const [review, setReview] = useState(false);

  useEffect(() => {
    const ctl = new AbortController();
    const timer = setTimeout(() => {
      (targets ? planPaperRebalance(targets, account, false, ctl.signal) : getPaperRebalance(account, ctl.signal))
        .then((p) => { setPlan(p); setPlanned(keep(targets ?? p.saved, p.rows)); setTargets((t) => keep(t ?? p.saved, p.rows)); setError(null); })
        .catch(() => { if (!ctl.signal.aborted) setError("load"); });
    }, targets ? WAIT_MS : 0);
    return () => { clearTimeout(timer); ctl.abort(); };
  }, [targets, account, visit, retry]);

  const save = () => {
    if (!targets) return;
    setSaving(true);
    planPaperRebalance(targets, account, true)
      .then((p) => { setPlan((cur) => (cur ? { ...cur, saved: p.saved } : p)); setError(null); })
      .catch(() => setError("save"))
      .finally(() => setSaving(false));
  };
  const failed = error && (
    <LoadError message={error === "save" ? "Chưa lưu được tỷ trọng." : plan ? "Chưa tính lại được lệnh. Số bên dưới là của lần tính trước." : "Không tải được tỷ trọng."}
      onRetry={() => { if (error === "save") save(); else { setError(null); setRetry((n) => n + 1); } }} />
  );
  if (!plan || !targets) {
    return failed || (
      <div aria-busy="true" className={SPLIT}>
        <Panel className={cx(PAD, "flex min-h-[420px] flex-col gap-4")}><Skeleton className="h-6 w-48" /><Skeleton className="h-5 w-72 max-w-full" />{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-12 w-full" />)}</Panel>
        <Panel className={cx(PAD, "flex min-h-[420px] flex-col gap-4")}><Skeleton className="h-6 w-44" /><Skeleton className="h-20 w-full" /><Skeleton className="h-40 w-full" /><Skeleton className="h-10 w-full" /></Panel>
      </div>
    );
  }
  const stale = !planned || !same(targets, planned);
  const dirty = !same(targets, plan.saved);
  const set = (symbol: string, v: number) => setTargets((t) => ({ ...t, [symbol]: v }));
  const applyCap = () => cap != null && setTargets((t) => {
    const next = { ...t };
    for (const r of plan.rows) if ((next[r.symbol] ?? r.current_pct ?? 0) > cap) next[r.symbol] = cap;
    return next;
  });
  const orders = [...plan.rows.filter((r) => r.side === "sell"), ...plan.rows.filter((r) => r.side === "buy")];
  const open = (r: PaperRebalanceRow) => {
    if (!r.side || r.price == null) return;
    setReview(false);
    if (dirty) save();      // quay lại sau khi đặt lệnh hoặc tải lại trang vẫn còn tỷ trọng đang làm dở
    onOrder(r.symbol, r.side, r.price, r.quantity);
  };
  const bad = plan.over || !plan.ok;
  const ready = !bad && !stale && !error && orders.length > 0;
  const dim = cx("transition-opacity", stale && "opacity-60");
  const message = plan.over ? "Mục tiêu vượt 100% tổng tài sản."
    : !plan.ok ? <>Thiếu <span className={cx("inline-block", PRIVATE)}>{fmtMoney(-plan.cash_after)}</span> sau phí và thuế.</>
      : plan.wait_sell ? "Cần chờ lệnh bán khớp trước khi mua."
        : orders.length ? `${fmtInt(orders.length)} thay đổi dự kiến. Chưa gửi lệnh.` : "Chưa có thay đổi đủ một lô 100 cp.";
  return (
    <>
      {failed}
      <div className={SPLIT}>
        <Panel aria-labelledby="paper-rebalance-h" className={PAD}>
          <div className="flex items-center justify-between gap-3">
            <Heading id="paper-rebalance-h">Tỷ trọng mục tiêu</Heading>
            <button type="button" className={BTN} disabled={Object.keys(targets).length === 0} onClick={() => setTargets({})}><RotateCcw aria-hidden="true" className="size-3.5" />Đặt lại</button>
          </div>
          <p className="m-0 mt-1 text-[13px] text-muted">Kéo thanh hoặc nhập tỷ lệ trên tổng tài sản.</p>
          <div aria-hidden="true" className={cx("grid border-b border-line py-3 text-xs text-muted sm:text-[13px]", COLS)}>
            <span>Mã</span><span>Đang có</span><span>Điều chỉnh</span><span>Mục tiêu</span><span className="text-right max-sm:hidden">Thay đổi dự tính</span>
          </div>
          <ul className="m-0 list-none p-0">
            {plan.rows.map((r) => {
              const value = targets[r.symbol] ?? r.current_pct ?? 0;
              return (
                <li key={r.symbol} className={cx("grid items-center border-b border-line py-2.5 sm:min-h-[68px]", COLS)}>
                  <span className="flex items-center gap-1.5 text-sm font-semibold text-fg sm:gap-2"><Dot className={color.get(r.symbol) ?? "bg-faint"} />{r.symbol}</span>
                  <span className="text-[13px] text-muted tabular-nums"><span className="sr-only">Đang có </span>{fmtShare1(r.current_pct)}</span>
                  <input type="range" min={0} max={100} step={0.1} value={Math.min(100, value)} aria-label={`Tỷ trọng mục tiêu của ${r.symbol}`} aria-valuetext={fmtShare1(value)}
                    onChange={(e) => set(r.symbol, Number(e.target.value))} style={{ "--fill": `${Math.min(100, value)}%` } as CSSProperties} className="weight-range" />
                  <WeightInput value={value} onCommit={(v) => set(r.symbol, v)} label={`Tỷ trọng mục tiêu của ${r.symbol}, phần trăm`} className="w-full" />
                  <Change r={r} className={cx(dim, "max-sm:col-span-2 max-sm:col-start-3")} />
                </li>
              );
            })}
          </ul>
          <div className="mt-4 flex flex-wrap items-center gap-2.5">
            <label htmlFor="paper-cap" className="text-[13px] text-muted">Tối đa mỗi mã</label>
            <WeightInput id="paper-cap" value={cap} onCommit={setCap} className="w-[88px]" />
            <button type="button" className={BTN} disabled={cap == null} onClick={applyCap}>Áp dụng</button>
          </div>
        </Panel>
        <Panel aria-labelledby="paper-plan-h" className={PAD}>
          <Heading id="paper-plan-h">Kiểm tra phương án</Heading>
          <div className={dim}>
            <div className={cx(BOX, "my-3.5")}>
              <p className="m-0 text-[13px] text-muted">Tiền còn lại sau khớp dự kiến</p>
              <p className={cx("m-0 text-[25px] leading-snug font-bold tracking-tight whitespace-nowrap tabular-nums", plan.cash_after < 0 ? "text-neg" : "text-pos", PRIVATE)}>{fmtMoney(plan.cash_after)}</p>
            </div>
            <dl className="m-0">
              <Line label="Tổng tỷ trọng mục tiêu" value={fmtShare1(plan.target_sum)} tone={plan.over ? "text-neg" : undefined} />
              <Line label="Tiền hiện có" value={fmtMoney(plan.cash_now)} className={PRIVATE} />
              {plan.waiting_sell_vnd > 0 && <Line label="Từ lệnh bán đang chờ khớp" value={fmtMoney(plan.waiting_sell_vnd)} className={PRIVATE} />}
              <Line label="Giá trị bán" value={fmtMoney(plan.sell_vnd)} className={PRIVATE} />
              <Line label="Giá trị mua" value={fmtMoney(plan.buy_vnd)} className={PRIVATE} />
              <Line label="Phí và thuế" value={fmtMoney(plan.cost_vnd)} className={PRIVATE} />
              {plan.repay_vnd > 0 && <Line label="Trả nợ Margin từ tiền bán" value={fmtMoney(plan.repay_vnd)} className={PRIVATE} />}
            </dl>
          </div>
          <p role="status" className={cx(BOX, "m-0 my-3 tabular-nums", bad ? "text-neg" : "text-muted")}>{message}</p>
          <p className="m-0 text-xs text-muted">Làm tròn xuống lô 100 cp. {plan.rows.some((r) => r.limited) && "Đã giới hạn số bán theo lượng khả dụng. "}Tỷ trọng sau khớp có thể khác mục tiêu.</p>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <button type="button" className={cx(BTN, "max-wide:h-11")} disabled={!dirty || saving} onClick={save}>{saving ? "Đang lưu…" : dirty ? "Lưu tỷ trọng" : "Đã lưu"}</button>
            <button type="button" className={cx(BTN_MAIN, "max-wide:h-11")} disabled={!ready} aria-haspopup="dialog" onClick={() => setReview(true)}>Xem lại</button>
          </div>
          <button type="button" className={cx(LINK_BTN, "mt-1.5 -ml-2")} disabled={!dirty || Object.keys(plan.saved).length === 0} onClick={() => setTargets(plan.saved)}>Dùng tỷ trọng đã lưu</button>
        </Panel>
      </div>
      {review && (
        <Modal title="Phương án dự kiến" onClose={() => setReview(false)}>
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {orders.map((r) => (
              <li key={r.symbol} className={cx(BOX, "flex items-center justify-between gap-3 py-2 pr-2")}>
                <span className="min-w-0 tabular-nums">
                  <b className="font-semibold">{r.symbol}</b> <span className={cx("font-semibold whitespace-nowrap", r.side === "buy" ? "text-pos" : "text-neg")}>{r.side === "buy" ? "Mua" : "Bán"} <span className={cx("inline-block", PRIVATE)}>{fmtInt(r.quantity)} cp</span></span>
                  <span className="block text-[13px] text-muted">Giá {fmtBoardPrice(r.price)} · <span className={PRIVATE}>{fmtMoney(r.value)}</span></span>
                </span>
                <button type="button" className={BTN} disabled={!ready} aria-label={`Mở phiếu ${r.side === "buy" ? "mua" : "bán"} ${r.symbol}`} onClick={() => open(r)}>Mở phiếu</button>
              </li>
            ))}
          </ul>
          <p className="m-0 text-xs text-muted">Chưa lệnh nào được gửi. Mỗi lệnh mở ở phiếu Đặt lệnh để bạn tự xác nhận{plan.wait_sell ? "; lệnh bán cần khớp trước lệnh mua" : ""}.</p>
        </Modal>
      )}
    </>
  );
}

const IDLE: Record<Exclude<PaperRebalanceRow["status"], "order">, string> = {
  none: "Giữ nguyên", small: "Chưa đủ một lô", not_arrived: "Chưa có cổ phiếu bán được", no_price: "Chưa có giá",
};

function Change({ r, className }: { r: PaperRebalanceRow; className?: string }) {
  const note = r.limited ? "Giới hạn khả dụng" : r.waiting ? `Đang chờ ${r.waiting > 0 ? "mua" : "bán"} ${fmtInt(Math.abs(r.waiting))}` : null;
  return (
    <span className={cx("min-w-0 text-right text-[13px] tabular-nums", className)}>
      {r.side ? <b className={cx("text-sm font-semibold", r.side === "buy" ? "text-pos" : "text-neg", PRIVATE)}>{r.side === "buy" ? "Mua" : "Bán"} {fmtInt(r.quantity)}</b>
        : <span className="text-muted">{r.status === "order" ? "" : IDLE[r.status]}</span>}
      {note && <span className={cx("block text-xs text-muted", !r.limited && PRIVATE)}>{note}</span>}
    </span>
  );
}
