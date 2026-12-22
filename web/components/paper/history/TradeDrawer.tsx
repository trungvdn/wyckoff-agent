"use client";

// Ngăn chi tiết một thương vụ: giá trước, trong và sau khi giữ, các khoản tiền, ghi chú của người dùng. Số liệu có sẵn trong
// dòng của bảng nên hiện ngay; chỉ biểu đồ và giá sau khi bán tải thêm.
import { useEffect, useState } from "react";
import { cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { ApiError, getPaperTrade, savePaperTradeNote } from "@/lib/api";
import { fmtBoardPrice, fmtDate, fmtInt, fmtMoney, fmtPct2, fmtPnl } from "@/lib/format";
import type { PaperTrade, PaperTradeDetail } from "@/lib/types";
import { LoadError } from "../LoadError";
import { DetailList, Drawer } from "../ui/Drawer";
import { markOf, polyline, realizedTone, useWidth } from "./parts";

const NOTE_MAX = 500;      // khớp TRADE_NOTE_MAX ở wyckoff/web/paper_routes.py

export function TradeDrawer({ t, account, draft, onDraft, onSaved, onClose }: {
  t: PaperTrade | null; account: string | null; draft: string | undefined; onDraft: (id: number, text: string) => void;
  onSaved: (id: number, note: string | null) => void; onClose: () => void;
}) {
  return (
    <Drawer open={t != null} onClose={onClose} title={t ? `Thương vụ ${t.symbol}` : ""}
      subtitle={t && (t.sell_date ? `Giữ ${fmtInt(t.held)} phiên, ${fmtDate(t.buy_date)} – ${fmtDate(t.sell_date)}` : `Mua ${fmtDate(t.buy_date)}, đã giữ ${fmtInt(t.held)} phiên`)}>
      {t && <Body key={t.id} t={t} account={account} draft={draft} onDraft={onDraft} onSaved={onSaved} />}
    </Drawer>
  );
}

function Body({ t, account, draft, onDraft, onSaved }: {
  t: PaperTrade; account: string | null; draft: string | undefined; onDraft: (id: number, text: string) => void; onSaved: (id: number, note: string | null) => void;
}) {
  const [d, setD] = useState<PaperTradeDetail | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const ctl = new AbortController();
    getPaperTrade(t.id, account, ctl.signal).then(setD).catch(() => { if (!ctl.signal.aborted) setFailed(true); });
    return () => ctl.abort();
  }, [t.id, account, attempt]);
  const m = t.money;
  const sellReasons = [...new Set(t.sells.map((s) => s.reason))].join(", ");
  const left = t.quantity - t.sold_quantity;
  return (
    <>
      <p className={cx("m-0 font-mono text-xl font-semibold tabular-nums", t.realized_vnd == null ? "text-fg" : realizedTone(t.realized_vnd))}>
        {t.realized_vnd == null ? <>{fmtPct2(t.open_pct)} <span className="font-sans text-sm font-normal text-muted">tạm tính, chưa chốt</span></> : fmtPnl(t.realized_vnd, t.realized_pct)}
      </p>
      {t.status === "partial" && <p className="m-0 text-muted tabular-nums">Đã bán {fmtInt(t.sold_quantity)}, còn giữ {fmtInt(left)} cổ phiếu. Số dưới đây chỉ tính phần đã bán.</p>}
      {failed ? <LoadError message="Không tải được giá quanh thương vụ này." onRetry={() => { setFailed(false); setAttempt((n) => n + 1); }} />
        : !t.path ? <p className="m-0 rounded-lg border border-line bg-sunken/50 px-3 py-3 text-muted">
          {t.path_note === "adjusted" ? "Giá cũ của mã đã được điều chỉnh theo quyền nên không so được với giá bạn mua. Lãi lỗ vẫn đúng." : "Chưa có giá đóng cửa của phiên mua. Biểu đồ hiện sau khi giá được cập nhật cuối ngày."}
        </p>
          : d ? <PriceChart d={d} /> : <Skeleton className="h-[210px] w-full" />}
      <DetailList title="Trong lúc giữ" rows={[
        { label: "Cao nhất so với giá vốn", value: fmtPct2(t.high_pct) },
        { label: "Thấp nhất so với giá vốn", value: fmtPct2(t.low_pct) },
        ...(t.sell_date && t.path ? [{ label: d?.after ? `Sau khi bán ${fmtInt(d.after.sessions)} phiên, so với giá bán` : "Sau khi bán, so với giá bán", value: fmtPct2(d?.after?.pct) }] : []),
        { label: "Lý do mua", value: <span className="font-sans">{t.reason}</span> },
        ...(sellReasons ? [{ label: "Lý do bán", value: <span className="font-sans">{sellReasons}</span> }] : []),
      ]} />
      {m ? (
        <DetailList title="Tiền" rows={[
          { label: `Mua ${fmtInt(t.sold_quantity)} giá ${fmtBoardPrice(t.buy_price)}`, value: fmtMoney(-m.buy) },
          { label: "Phí mua", value: fmtMoney(-m.buy_fee) },
          ...t.sells.map((s) => ({ label: `Bán ${fmtInt(s.quantity)} giá ${fmtBoardPrice(s.price)}, ${fmtDate(s.date).slice(0, 5)}`, value: fmtMoney(s.value, true) })),
          { label: "Phí bán", value: fmtMoney(-m.sell_fee) },
          { label: "Thuế bán", value: fmtMoney(-m.tax) },
          ...(m.rights ? [{ label: "Bù điều chỉnh quyền", value: fmtMoney(m.rights, true) }] : []),
          { label: "Lãi lỗ đã chốt", value: fmtMoney(t.realized_vnd, true), tone: realizedTone(t.realized_vnd), strong: true },
        ]} />
      ) : (
        <DetailList title="Tiền" rows={[
          { label: `Mua ${fmtInt(t.quantity)} giá ${fmtBoardPrice(t.buy_price)}`, value: fmtMoney(-t.buy_value) },
          { label: "Phí mua", value: fmtMoney(-t.buy_fee) },
        ]} />
      )}
      <NoteForm t={t} account={account} draft={draft} onDraft={onDraft} onSaved={onSaved} />
    </>
  );
}

function NoteForm({ t, account, draft, onDraft, onSaved }: {
  t: PaperTrade; account: string | null; draft: string | undefined; onDraft: (id: number, text: string) => void; onSaved: (id: number, note: string | null) => void;
}) {
  const text = draft ?? t.note ?? "";
  const dirty = text.trim() !== (t.note ?? "");
  const [state, setState] = useState<"idle" | "saving" | "saved">("idle");
  const [error, setError] = useState<string | null>(null);
  const save = () => {
    setState("saving");
    setError(null);
    savePaperTradeNote(t.id, text, account)
      .then((r) => { onSaved(t.id, r.note); setState("saved"); })
      .catch((err: unknown) => { setState("idle"); setError(err instanceof ApiError && err.status < 500 ? err.message : "Chưa lưu được ghi chú. Kiểm tra kết nối rồi thử lại."); });
  };
  return (
    <form className="flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); if (dirty && state !== "saving") save(); }}>
      <label htmlFor="paper-trade-note" className="font-semibold">Ghi chú của bạn</label>
      <textarea id="paper-trade-note" value={text} maxLength={NOTE_MAX} rows={4} readOnly={state === "saving"} onChange={(e) => { onDraft(t.id, e.target.value); setState("idle"); }}
        aria-describedby="paper-trade-note-help" placeholder="Vì sao bạn mua, vì sao bạn bán? Lần sau bạn sẽ làm gì khác?"
        className="w-full resize-y rounded-lg border border-field-line bg-sunken px-3 py-2 text-sm text-fg outline-none placeholder:text-faint focus:border-pos" />
      <div className="flex min-h-10 items-center justify-between gap-3">
        <span id="paper-trade-note-help" className="text-xs text-muted">Chỉ bạn đọc được. <span className="tabular-nums">{fmtInt(text.length)}/{fmtInt(NOTE_MAX)}</span></span>
        <button type="submit" disabled={!dirty || state === "saving"}
          className="h-10 cursor-pointer rounded-lg bg-pos px-4 text-sm font-semibold whitespace-nowrap text-on-pos transition-colors hover:bg-pos-hover disabled:cursor-not-allowed disabled:opacity-40">
          {state === "saving" ? "Đang lưu…" : "Lưu ghi chú"}
        </button>
      </div>
      <p role="status" className={cx("m-0 min-h-5 text-xs", error ? "text-neg" : "text-muted")}>{error ?? (state === "saved" ? "Đã lưu ghi chú." : "")}</p>
    </form>
  );
}

function PriceChart({ d }: { d: PaperTradeDetail }) {
  const [ref, W] = useWidth<HTMLDivElement>();
  const H = 210;
  const [L, R, T, B] = [4, 44, 12, 26];
  const p = d.prices;
  const at = (day: string) => p.findIndex((q) => q.date === day);
  const i0 = at(d.buy_date);
  // Phiên bán chưa có nến (vừa bán trong phiên) thì dừng ở phiên cuối đang có
  const i1 = d.sell_date && at(d.sell_date) >= 0 ? at(d.sell_date) : p.length - 1;
  const all = [...p.map((q) => q.close), d.unit_cost, d.buy_price, ...d.sells.map((s) => s.price)];
  const lo = Math.min(...all);
  const hi = Math.max(...all);
  const pad = (hi - lo || hi * 0.02) * 0.08;
  const x = (i: number) => L + (i / Math.max(1, p.length - 1)) * (W - L - R);
  const y = (v: number) => T + ((hi + pad - v) / (hi - lo + 2 * pad)) * (H - T - B);
  const line = (a: number, b: number) => polyline(p.slice(a, b + 1).map((q, k) => [x(a + k), y(q.close)] as const));
  const tone = markOf(d.realized_pct ?? d.open_pct ?? 0);
  const gap = x(i1) - x(i0) > 84;
  return (
    <div ref={ref} style={{ height: H }}>
      {W > 0 && p.length > 0 && (
        <svg width={W} height={H} role="img" className="block"
          aria-label={`Giá đóng cửa ${d.symbol} từ ${fmtDate(p[0].date)} tới ${fmtDate(p[p.length - 1].date)}, mua giá ${fmtBoardPrice(d.buy_price)}${d.sell_price ? `, bán giá ${fmtBoardPrice(d.sell_price)}` : ""}`}>
          <rect x={x(i0)} y={T} width={Math.max(2, x(i1) - x(i0))} height={H - T - B} className="fill-raised/60" />
          <line x1={L} x2={W - R} y1={y(d.unit_cost)} y2={y(d.unit_cost)} strokeDasharray="4 4" className="stroke-faint" />
          <text x={W - R + 6} y={y(d.unit_cost) + 4} className="fill-muted text-xs">Vốn</text>
          <path d={line(0, p.length - 1)} fill="none" strokeWidth={1.5} className="stroke-faint" />
          <path d={line(i0, i1)} fill="none" strokeWidth={2.5} strokeLinejoin="round" className={tone.stroke} />
          <circle cx={x(i0)} cy={y(d.buy_price)} r={5} strokeWidth={2} className="fill-surface stroke-fg" />
          {d.sells.map((s, k) => <circle key={k} cx={x(at(s.date) >= 0 ? at(s.date) : i1)} cy={y(s.price)} r={5} strokeWidth={2} className={cx("stroke-surface", tone.fill)} />)}
          <text x={x(i0)} y={H - 6} textAnchor={i0 === 0 ? "start" : "middle"} className="fill-muted text-xs tabular-nums">Mua {fmtDate(d.buy_date).slice(0, 5)}</text>
          {d.sell_date && gap && <text x={x(i1)} y={H - 6} textAnchor={i1 === p.length - 1 ? "end" : "middle"} className="fill-muted text-xs tabular-nums">Bán {fmtDate(d.sell_date).slice(0, 5)}</text>}
        </svg>
      )}
    </div>
  );
}
