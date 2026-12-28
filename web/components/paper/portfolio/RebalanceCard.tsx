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
import { BOX, BTN, Modal, SheetHead, SymbolCell } from "./parts";
import css from "./Portfolio.module.css";
import { WeightInput } from "./WeightInput";

type Targets = Record<string, number>;
const WAIT_MS = 200;
/** Bỏ các mã không còn trong phương án (đã bán hết); không có gì để bỏ thì giữ nguyên đối tượng để không tính lại. */
const keep = (t: Targets, rows: PaperRebalanceRow[]) => {
  const held = new Set(rows.map((r) => r.symbol));
  return Object.keys(t).every((k) => held.has(k)) ? t : Object.fromEntries(Object.entries(t).filter(([k]) => held.has(k)));
};
const same = (a: Targets, b: Targets) => Object.keys(a).length === Object.keys(b).length && Object.entries(a).every(([k, v]) => b[k] === v);

export function RebalanceCard({ account, visit, color, names, onBack, onOrder }: {
  account: string | null;
  /** Tăng mỗi lần quay lại tab hoặc danh mục đổi: tính lại theo giá, lệnh mới */
  visit: number;
  color: Map<string, string>;
  names: Map<string, string>;
  onBack: () => void;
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
    <LoadError className="mb-3" message={error === "save" ? "Chưa lưu được tỷ trọng." : plan ? "Chưa tính lại được lệnh. Số bên dưới là của lần tính trước." : "Không tải được tỷ trọng."}
      onRetry={() => { if (error === "save") save(); else { setError(null); setRetry((n) => n + 1); } }} />
  );
  if (!plan || !targets) {
    return (
      <section aria-labelledby="paper-rebalance-h" aria-busy={!failed} className={cx(css.sheet, css.split)}>
        <div className={css.main}>
          <SheetHead id="paper-rebalance-h" title="Tỷ trọng mục tiêu" onBack={onBack} />
          {failed || <div className="flex min-h-[420px] flex-col gap-5 pt-3">{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-[52px] w-full" />)}</div>}
        </div>
        <div className={css.rules}>{!failed && <div className="flex flex-col gap-4"><Skeleton className="h-5 w-40" /><Skeleton className="h-14 w-full" /><Skeleton className="h-52 w-full" /><Skeleton className="h-10 w-full" /></div>}</div>
      </section>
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
      <div className={cx(css.sheet, css.split)}>
        <section aria-labelledby="paper-rebalance-h" className={css.main}>
          <SheetHead id="paper-rebalance-h" title="Tỷ trọng mục tiêu" count={plan.rows.length} onBack={onBack}>
            <button type="button" className={css.ctl} disabled={Object.keys(targets).length === 0} onClick={() => setTargets({})}><RotateCcw aria-hidden="true" className="size-3.5" />Đặt lại</button>
          </SheetHead>
          {failed}
          <div aria-hidden="true" className={cx(css.target, css.targetHead)}><span>Mã</span><span>Đang có</span><span>Điều chỉnh</span><span>Mục tiêu</span><span>Thay đổi</span></div>
          <ul className={css.targets}>
            {plan.rows.map((r) => {
              const value = targets[r.symbol] ?? r.current_pct ?? 0;
              return (
                <li key={r.symbol} className={css.target}>
                  <SymbolCell symbol={r.symbol} name={names.get(r.symbol)} />
                  <span><span className="sr-only">Đang có </span>{fmtShare1(r.current_pct)}<span aria-hidden="true" className={css.track}><i className={color.get(r.symbol) ?? "bg-faint"} style={{ width: `${Math.min(100, r.current_pct ?? 0)}%` }} /></span></span>
                  <input type="range" min={0} max={100} step={0.1} value={Math.min(100, value)} aria-label={`Tỷ trọng mục tiêu của ${r.symbol}`} aria-valuetext={fmtShare1(value)}
                    onChange={(e) => set(r.symbol, Number(e.target.value))} style={{ "--fill": `${Math.min(100, value)}%` } as CSSProperties} className="weight-range" />
                  <WeightInput value={value} onCommit={(v) => set(r.symbol, v)} label={`Tỷ trọng mục tiêu của ${r.symbol}, phần trăm`} className="w-full" />
                  <Change r={r} className={dim} />
                </li>
              );
            })}
          </ul>
          <div className={css.under}>
            <label htmlFor="paper-cap">Tối đa mỗi mã</label>
            <WeightInput id="paper-cap" value={cap} onCommit={setCap} className="w-[86px]" />
            <button type="button" className={css.ctl} disabled={cap == null} onClick={applyCap}>Áp dụng</button>
            <span className="ml-auto">Kéo thanh hoặc nhập tỷ lệ trên tổng tài sản.</span>
          </div>
        </section>
        <section aria-labelledby="paper-plan-h" className={css.rules}>
          <div className={css.rulesHead}>
            <h2 id="paper-plan-h">Kiểm tra phương án</h2>
            <button type="button" className={css.add} disabled={!dirty || Object.keys(plan.saved).length === 0} onClick={() => setTargets(plan.saved)}>Dùng tỷ trọng đã lưu</button>
          </div>
          <div className={dim}>
            <p className={cx(css.dim, "m-0 mt-3")}>Tiền còn lại sau khớp dự kiến</p>
            <p className={cx(css.big, plan.cash_after < 0 && "text-neg", PRIVATE)}>{fmtMoney(plan.cash_after)}</p>
            <dl className={css.sum}>
              <Sum label="Tổng tỷ trọng mục tiêu" value={fmtShare1(plan.target_sum)} className={plan.over ? "text-neg" : undefined} />
              <Sum label="Tiền hiện có" value={fmtMoney(plan.cash_now)} className={PRIVATE} />
              {plan.waiting_sell_vnd > 0 && <Sum label="Từ lệnh bán đang chờ khớp" value={fmtMoney(plan.waiting_sell_vnd)} className={PRIVATE} />}
              <Sum label="Giá trị bán" value={fmtMoney(plan.sell_vnd)} className={PRIVATE} />
              <Sum label="Giá trị mua" value={fmtMoney(plan.buy_vnd)} className={PRIVATE} />
              <Sum label="Phí và thuế" value={fmtMoney(plan.cost_vnd)} className={PRIVATE} />
              {plan.repay_vnd > 0 && <Sum label="Trả nợ Margin từ tiền bán" value={fmtMoney(plan.repay_vnd)} className={PRIVATE} />}
            </dl>
          </div>
          <p role="status" className={cx(css.verdict, bad && "text-neg")}>{message}</p>
          <p className={css.footnote}>Làm tròn xuống lô 100 cp. {plan.rows.some((r) => r.limited) && "Đã giới hạn số bán theo lượng khả dụng. "}Tỷ trọng sau khớp có thể khác mục tiêu.</p>
          <div className={css.actions}>
            <button type="button" className={css.quiet} disabled={!dirty || saving} onClick={save}>{saving ? "Đang lưu…" : dirty ? "Lưu tỷ trọng" : "Đã lưu"}</button>
            <button type="button" className={css.lead} disabled={!ready} aria-haspopup="dialog" onClick={() => setReview(true)}>Xem lại</button>
          </div>
        </section>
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

const Sum = ({ label, value, className }: { label: string; value: string; className?: string }) => <div><dt>{label}</dt><dd className={className}>{value}</dd></div>;

function Change({ r, className }: { r: PaperRebalanceRow; className?: string }) {
  const note = r.limited ? "Giới hạn khả dụng" : r.waiting ? `Đang chờ ${r.waiting > 0 ? "mua" : "bán"} ${fmtInt(Math.abs(r.waiting))}` : null;
  return (
    <span className={cx(css.change, className)}>
      {r.side ? <span className={cx("inline-block", r.side === "buy" ? "text-pos" : "text-neg", PRIVATE)}>{r.side === "buy" ? "Mua" : "Bán"} {fmtInt(r.quantity)}</span>
        : <span className={css.idle}>{r.status === "order" ? "" : IDLE[r.status]}</span>}
      {note && <small className={r.limited ? undefined : PRIVATE}>{note}</small>}
    </span>
  );
}
