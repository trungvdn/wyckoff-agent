"use client";

// Tab Quy tắc bán của thẻ Đặt lệnh (docs/paper-trading.md#tab-quy-tắc-bán): mọi mã đang giữ của tài khoản đang chọn
// (`?tai-khoan=`), mỗi mã một thẻ có vị thế, quy tắc, trạng thái Đạt / Gần đạt / Chưa đạt và mức kích hoạt; thêm, sửa (hộp
// PaperRuleDialog điền sẵn thông số), xóa (hộp xác nhận ghi rõ mã và quy tắc). Trạng thái do server chấm (`evaluate_rule`,
// ngưỡng gần đạt `NEAR_RULE_PCT`), giao diện chỉ hiển thị. Hệ thống không tự bán, không khuyên bán (mục Nguyên tắc).
// Thẻ xếp theo trạng thái quy tắc (Đạt, Gần đạt, Chưa đạt, Chưa có quy tắc; cùng nhóm theo mã), không theo lãi lỗ; lọc
// nhanh Tất cả / Chưa có quy tắc / Đạt điều kiện bán (`Segmented`, cùng bộ lọc tab Sổ lệnh) chạy trên dữ liệu đã tải.
import { ArrowDownRight, Pencil, Plus, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { RuleBadges, StatusChip } from "@/components/portfolio/RulesPanel";
import { errMessage } from "@/components/portfolio/OrderTicket";
import { Button } from "@/components/ui/Button";
import { Card, cx } from "@/components/ui/Card";
import { deletePaperRule, getPaperRulesOverview } from "@/lib/api";
import { fmtBoardPrice, fmtDate, fmtInt, fmtPnl, fmtRate } from "@/lib/format";
import { ruleThresholdText } from "@/lib/today";
import type { PaperRulesOverview, PaperRulesPosition, RuleItem } from "@/lib/types";
import { pnlTone } from "./labels";
import { PaperRuleDialog } from "./PaperRuleDialog";
import { Segmented } from "./ui/Filters";

type Editing = { symbol: string; rule: RuleItem | null };
type Filter = "all" | "none" | "met";

const FILTERS: { id: Filter; label: string; empty: string }[] = [
  { id: "all", label: "Tất cả", empty: "" },
  { id: "none", label: "Chưa có quy tắc", empty: "Mã nào đang giữ cũng đã có quy tắc bán." },
  { id: "met", label: "Đạt điều kiện bán", empty: "Chưa có mã nào có quy tắc đạt." },
];

/** Nhóm sắp xếp: 0 có quy tắc Đạt, 1 Gần đạt, 2 có quy tắc nhưng Chưa đạt, 3 chưa có quy tắc. */
function rankOf(p: PaperRulesPosition): number {
  if (p.rules.length === 0) return 3;
  if (p.rules.some((r) => r.met)) return 0;
  return p.rules.some((r) => r.near) ? 1 : 2;
}

function matches(p: PaperRulesPosition, f: Filter): boolean {
  return f === "all" || (f === "none" ? p.rules.length === 0 : p.rules.some((r) => r.met));
}

/** Theo nhóm trạng thái rồi theo mã (A–Z), không đổi mảng gốc. */
function sortPositions(ps: PaperRulesPosition[]): PaperRulesPosition[] {
  return [...ps].sort((a, b) => rankOf(a) - rankOf(b) || a.symbol.localeCompare(b.symbol));
}

export function PaperRulesTab({ account, symbol, version = 0, onChanged, onSymbol, onSell }: {
  account: string | null;
  /** Mã đang chọn ở khung Đặt lệnh: thẻ của mã đó được đánh dấu */
  symbol: string;
  /** Tăng khi quy tắc hoặc vị thế đổi (form Bán, Danh mục, lệnh khớp, tab này lưu xong): tải lại */
  version?: number;
  /** Quy tắc vừa thêm, sửa, xóa ở đây: form Bán và Danh mục tải lại */
  onChanged?: () => void;
  onSymbol: (s: string) => void;
  /** Chọn mã và chuyển khung Đặt lệnh sang chiều Bán (người dùng tự nhập giá, khối lượng) */
  onSell: (s: string) => void;
}) {
  const [loaded, setLoaded] = useState<{ key: string; data: PaperRulesOverview | null; error: string | null } | null>(null);
  const [tick, setTick] = useState(0);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [removing, setRemoving] = useState<{ symbol: string; rule: RuleItem } | null>(null);
  const key = account ?? "";
  // Bộ lọc theo tài khoản: đổi tài khoản thì về Tất cả
  const [picked, setPicked] = useState<{ key: string; filter: Filter }>({ key, filter: "all" });
  const filter = picked.key === key ? picked.filter : "all";
  // Lưu, xóa xong thẻ có thể đổi chỗ (sắp xếp theo trạng thái): cuộn tới thẻ đó khi dữ liệu mới về
  const follow = useRef<{ symbol: string; after: unknown } | null>(null);

  useEffect(() => {
    const ctl = new AbortController();
    getPaperRulesOverview(ctl.signal, account).then(
      (d) => setLoaded({ key, data: d, error: null }),
      (err: unknown) => {
        if (!ctl.signal.aborted) setLoaded((cur) => ({ key, data: cur?.key === key ? cur.data : null, error: errMessage(err, "Không tải được quy tắc bán.").message }));
      },
    );
    return () => ctl.abort();
  }, [account, key, tick, version]);

  // Đổi tài khoản: giữ số của tài khoản trước (mờ, không sửa được) tới khi tài khoản mới về
  const fresh = loaded?.key === key;
  const data = loaded?.data ?? null;
  const stale = data != null && !fresh;
  // Trang báo lại qua `version` khi có `onChanged`; không có thì tự tải lại
  const changed = () => { if (onChanged) onChanged(); else setTick((t) => t + 1); };
  const readOnly = data?.closed ?? false;
  const locked = stale || readOnly;
  const done = (sym: string) => { follow.current = { symbol: sym, after: loaded }; changed(); };

  useEffect(() => {
    const f = follow.current;
    if (!f || loaded === f.after) return;
    follow.current = null;
    document.getElementById(`paper-rules-${f.symbol}`)?.closest("li")?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [loaded]);

  const positions = data ? sortPositions(data.positions) : [];
  const shown = positions.filter((p) => matches(p, filter));
  const counts: Record<Filter, number> = {
    all: positions.length,
    none: positions.filter((p) => matches(p, "none")).length,
    met: positions.filter((p) => matches(p, "met")).length,
  };

  return (
    <Card labelledBy="paper-rules-tab-h" aria-busy={!fresh || undefined}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="paper-rules-tab-h" className="m-0 text-base font-semibold">Quy tắc bán của mã đang nắm giữ</h2>
        {data?.positions[0]?.as_of && <span className="text-xs text-muted">Theo giá đóng cửa phiên {fmtDate(data.positions[0].as_of)}</span>}
      </div>
      <p className="m-0 text-xs text-muted">
        Quy tắc chấm theo giá vốn của tài khoản ảo và giá đóng cửa. Gần đạt khi giá còn cách mức kích hoạt không quá {fmtRate(data?.near_pct ?? null)}.
        Hệ thống chỉ báo trạng thái và gửi thông báo khi quy tắc chuyển sang Gần đạt hoặc Đạt; không tự bán, bạn tự quyết định và đặt lệnh.
      </p>
      {readOnly && <p role="status" className="m-0 rounded-md border border-line bg-sunken px-3 py-2 text-xs text-muted">Tài khoản giải đã đóng, quy tắc chỉ còn xem.</p>}
      {data && data.positions.length > 0 && <Summary data={data} />}
      {data && data.positions.length > 0 && (
        <div><Segmented label="Lọc mã đang nắm giữ" value={filter} onChange={(f) => setPicked({ key, filter: f })}
          options={FILTERS.map((f) => ({ id: f.id, label: f.label, count: counts[f.id] }))} /></div>
      )}
      {loaded?.error && fresh && (
        <div role="alert" className="flex flex-wrap items-center gap-2 text-sm text-neg">
          {loaded.error}
          <Button variant="ghost" onClick={() => setTick((t) => t + 1)}>Thử lại</Button>
        </div>
      )}
      {!data && !loaded?.error && <RulesSkeleton />}
      {data && (
        <div className={cx("flex flex-col gap-3 transition-opacity duration-150", stale && "pointer-events-none opacity-60")}>
          {data.positions.length === 0 ? (
            <p className="m-0 rounded-md border border-dashed border-line px-4 py-6 text-center text-sm text-muted">
              Chưa nắm giữ cổ phiếu nào. Quy tắc bán đặt cho mã đang giữ; mua xong thì thêm quy tắc ở đây hoặc ở form Bán.
            </p>
          ) : (
            <div>
            {shown.length === 0 ? (
              <p className="m-0 rounded-md border border-dashed border-line px-4 py-6 text-center text-sm text-muted">
                {FILTERS.find((x) => x.id === filter)?.empty}
              </p>
            ) : (
            <ul className="m-0 flex list-none flex-col gap-3 p-0" aria-label="Mã đang nắm giữ, xếp theo trạng thái quy tắc">
              {shown.map((p) => (
                <PositionCard key={p.symbol} p={p} max={data.max} current={p.symbol === symbol} locked={locked}
                  onSymbol={onSymbol} onSell={onSell}
                  onAdd={() => setEditing({ symbol: p.symbol, rule: null })}
                  onEdit={(r) => setEditing({ symbol: p.symbol, rule: r })}
                  onRemove={(r) => setRemoving({ symbol: p.symbol, rule: r })} />
              ))}
            </ul>
            )}
            </div>
          )}
          {filter === "all" && data.pending.length > 0 && (
            <section aria-labelledby="paper-rules-pending-h" className="flex flex-col gap-1.5">
              <h3 id="paper-rules-pending-h" className="m-0 text-sm font-semibold text-fg-2">Quy tắc đặt trước (chưa giữ mã)</h3>
              <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
                {data.pending.flatMap((g) => g.rules.map((r) => (
                  <li key={r.key} className="flex min-w-0 items-center justify-between gap-2 rounded-md border border-line bg-sunken px-3 py-1.5 text-xs">
                    <span className="min-w-0 truncate"><span className="font-mono font-semibold text-fg">{g.symbol}</span> · <span title={r.label}>{r.label}</span></span>
                    <RuleActions rule={r} symbol={g.symbol} locked={locked}
                      onEdit={() => setEditing({ symbol: g.symbol, rule: r })} onRemove={() => setRemoving({ symbol: g.symbol, rule: r })} />
                  </li>
                )))}
              </ul>
              <p className="m-0 text-xs text-faint">Mức kích hoạt tính từ phiên mua đầu tiên, sau khi lệnh mua khớp.</p>
            </section>
          )}
        </div>
      )}
      {editing && data && (
        <PaperRuleDialog symbol={editing.symbol} rule={editing.rule} catalog={data.catalog} onClose={() => setEditing(null)}
          onSaved={() => { const s = editing.symbol; setEditing(null); done(s); }} />
      )}
      {removing && (
        <ConfirmRemove symbol={removing.symbol} rule={removing.rule} account={account}
          onClose={() => setRemoving(null)} onDone={() => { const s = removing.symbol; setRemoving(null); done(s); }} />
      )}
    </Card>
  );
}

/** Cụm hành động ở hàng tiêu đề thẻ: hai nút viền cùng cỡ, khác màu và biểu tượng (Thêm quy tắc trung tính, Đặt lệnh Bán
 *  viền đỏ), cách nhau 8px nên không bấm nhầm; màn hẹp thì cả cụm xuống hàng dưới mã, hai nút vẫn cạnh nhau. */
const ACTION = "inline-flex h-9 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-3 text-[13px] font-semibold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pos disabled:cursor-not-allowed disabled:opacity-50";

function PositionCard({ p, max, current, locked, onSymbol, onSell, onAdd, onEdit, onRemove }: {
  p: PaperRulesPosition;
  max: number;
  current: boolean;
  locked: boolean;
  onSymbol: (s: string) => void;
  onSell: (s: string) => void;
  onAdd: () => void;
  onEdit: (r: RuleItem) => void;
  onRemove: (r: RuleItem) => void;
}) {
  const full = p.rules.length >= max;
  const headId = `paper-rules-${p.symbol}`;
  const fullId = `${headId}-full`;
  return (
    <li aria-labelledby={headId} className={cx("@container flex flex-col overflow-hidden rounded-lg border bg-surface", current ? "border-pos/60" : "border-line")}>
      {/* Hàng tiêu đề: mã, số quy tắc, nhãn chốt bên trái; cụm hành động bên phải (xuống hàng khi hẹp) */}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 pt-3 pb-2.5">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
          <h3 id={headId} className="m-0 leading-none">
            <button type="button" onClick={() => onSymbol(p.symbol)} aria-label={`${p.symbol}: chọn mã ở khung Đặt lệnh`}
              className="cursor-pointer rounded font-mono text-lg font-bold tracking-wide text-fg hover:text-pos focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pos">
              {p.symbol}
            </button>
          </h3>
          <span className="text-xs text-muted">{p.rules.length > 0 ? `${fmtInt(p.rules.length)} quy tắc` : "Chưa có quy tắc"}</span>
          {p.rules.length > 0 && <RuleBadges row={{ exit: p.exit }} />}
        </div>
        {!locked && (
          <div role="group" aria-label={`Thao tác với ${p.symbol}`} className="flex flex-none items-center gap-2">
            <button type="button" onClick={onAdd} disabled={full} aria-describedby={full ? fullId : undefined}
              aria-label={`Thêm quy tắc bán cho ${p.symbol}`}
              className={cx(ACTION, "border-line-strong bg-transparent text-fg hover:enabled:border-muted hover:enabled:bg-raised")}>
              <Plus aria-hidden="true" className="size-4" strokeWidth={2} /> Thêm quy tắc
            </button>
            <button type="button" onClick={() => onSell(p.symbol)} aria-label={`Đặt lệnh Bán ${p.symbol}: chuyển khung Đặt lệnh sang chiều Bán`}
              className={cx(ACTION, "border-neg/60 bg-transparent text-neg hover:bg-neg-soft")}>
              <ArrowDownRight aria-hidden="true" className="size-4" strokeWidth={2} /> Đặt lệnh Bán
            </button>
          </div>
        )}
      </div>
      {/* Chỉ số vị thế: nhãn nhỏ trên, số đơn cách dưới, cột thẳng hàng; 2 cột khi thẻ hẹp, 4 cột khi rộng (cột
          Lãi lỗ rộng hơn để đủ số tiền và %) */}
      <dl className="m-0 grid grid-cols-2 gap-x-4 gap-y-2 border-y border-line bg-sunken/60 px-4 py-2.5 @xl:grid-cols-[repeat(3,minmax(0,1fr))_minmax(0,1.6fr)]">
        <Fact label="KL (khả dụng)" value={`${fmtInt(p.quantity)} (${fmtInt(p.available)})`} />
        <Fact label="Giá vốn" value={fmtBoardPrice(p.avg_cost)} />
        <Fact label="Giá đóng cửa" value={fmtBoardPrice(p.close)} />
        <Fact label="Lãi lỗ tạm tính" value={fmtPnl(p.pnl_vnd, p.pnl_pct)} tone={pnlTone(p.pnl_vnd)} className="col-span-2 @xl:col-span-1" />
      </dl>
      <div className="px-4 pt-2.5 pb-3">
        {p.rules.length === 0 ? (
          <p className="m-0 text-[13px] text-muted">Chưa đặt quy tắc bán cho {p.symbol}.</p>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-1.5 p-0" aria-label={`Quy tắc bán của ${p.symbol}`}>
            {p.rules.map((r) => (
              <RuleRow key={r.key} r={r} symbol={p.symbol} held={p.held} groupReady={p.exit[r.side].ready} locked={locked}
                onEdit={() => onEdit(r)} onRemove={() => onRemove(r)} />
            ))}
          </ul>
        )}
        {full && !locked && <p id={fullId} className="mt-2 mb-0 text-xs text-faint">Đã đủ {fmtInt(max)} quy tắc cho mã này: xóa bớt để thêm.</p>}
      </div>
    </li>
  );
}

/** Nền nhạt theo trạng thái (kèm chip có chữ và biểu tượng, không chỉ dựa vào màu). */
function rowTone(r: RuleItem, groupReady: boolean): string {
  if (r.met && groupReady) return r.side === "profit" ? "border-pos/40 bg-pos-soft" : "border-neg/40 bg-neg-soft";
  if (r.met) return "border-line-strong bg-sunken";
  return r.near ? "border-event/40 bg-event-soft" : "border-line bg-sunken";
}

/** Một quy tắc: thẻ rộng thì một hàng [trạng thái + tên] [mức kích hoạt, căn phải] [Sửa Xóa]; hẹp thì hai hàng. */
function RuleRow({ r, symbol, held, groupReady, locked, onEdit, onRemove }: {
  r: RuleItem;
  symbol: string;
  held: boolean;
  groupReady: boolean;
  locked: boolean;
  onEdit: () => void;
  onRemove: () => void;
}) {
  return (
    <li className={cx("grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 rounded-md border px-3 py-2 @lg:grid-cols-[minmax(0,1fr)_auto_auto]", rowTone(r, groupReady))}>
      <div className="col-span-2 flex min-w-0 items-center gap-2.5 @lg:col-span-1">
        <span className="flex-none"><StatusChip rule={r} groupReady={groupReady} short /></span>
        <span className="min-w-0 truncate text-[13px] font-medium text-fg" title={r.label}>{r.label}</span>
      </div>
      <div className="flex min-w-0 flex-col @lg:items-end">
        <span className="text-[11px] leading-4 text-muted">Mức kích hoạt</span>
        <span className="font-mono text-[13px] text-fg tabular-nums">
          {held ? ruleThresholdText(r, fmtBoardPrice) : "—"}
          {r.met && r.since && <span className="ml-1.5 font-sans text-[11px] text-muted">từ {fmtDate(r.since)}</span>}
        </span>
      </div>
      <RuleActions rule={r} symbol={symbol} locked={locked} onEdit={onEdit} onRemove={onRemove} />
    </li>
  );
}

function Fact({ label, value, tone, className }: { label: string; value: string; tone?: string; className?: string }) {
  return (
    <div className={cx("flex min-w-0 flex-col gap-0.5", className)}>
      <dt className="text-[11px] leading-4 text-muted">{label}</dt>
      <dd className={cx("m-0 truncate font-mono text-[13px] font-medium text-fg tabular-nums", tone)} title={value}>{value}</dd>
    </div>
  );
}

function RuleActions({ rule, symbol, locked, onEdit, onRemove }: { rule: RuleItem; symbol: string; locked: boolean; onEdit: () => void; onRemove: () => void }) {
  if (locked) return null;
  const btn = "inline-flex h-9 min-w-9 cursor-pointer items-center justify-center gap-1 rounded-md px-2 text-xs font-medium text-muted transition-colors hover:bg-raised focus-visible:outline-2 focus-visible:outline-pos";
  return (
    <div className="flex flex-none items-center justify-end gap-1">
      <button type="button" onClick={onEdit} className={cx(btn, "hover:text-fg")} aria-label={`Sửa quy tắc ${rule.label} của ${symbol}`}>
        <Pencil aria-hidden="true" className="size-3.5" /> Sửa
      </button>
      <button type="button" onClick={onRemove} className={cx(btn, "hover:text-neg")} aria-label={`Xóa quy tắc ${rule.label} của ${symbol}`}>
        <Trash2 aria-hidden="true" className="size-3.5" /> Xóa
      </button>
    </div>
  );
}

function ConfirmRemove({ symbol, rule, account, onClose, onDone }: {
  symbol: string;
  rule: RuleItem;
  account: string | null;
  onClose: () => void;
  onDone: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  async function confirm() {
    setBusy(true);
    setError(null);
    try {
      await deletePaperRule(rule.id, account);
      onDone();
    } catch (err) {
      setError(errMessage(err, "Không xóa được quy tắc.").message);
      setBusy(false);
    }
  }

  return (
    <dialog ref={ref} aria-labelledby="paper-rule-remove-h" aria-describedby="paper-rule-remove-d" onClose={onClose}
      className="m-auto w-[440px] max-w-[calc(100vw-32px)] rounded-xl border border-line bg-surface p-5 text-sm text-fg backdrop:bg-black/60">
      <h2 id="paper-rule-remove-h" className="m-0 text-lg font-semibold">Xóa quy tắc bán của {symbol}?</h2>
      <p id="paper-rule-remove-d" className="mt-2 mb-0 text-fg-2">
        Quy tắc <span className="font-semibold text-fg">{rule.label}</span> của mã <span className="font-mono font-semibold text-fg">{symbol}</span> sẽ
        bị xóa và không còn được chấm hay thông báo. Vị thế và lệnh không đổi.
      </p>
      {error && <p role="alert" className="mt-2 mb-0 text-neg">{error}</p>}
      <div className="mt-4 flex justify-end gap-2">
        <Button variant="ghost" disabled={busy} onClick={() => ref.current?.close()} autoFocus>Không xóa</Button>
        <Button disabled={busy} onClick={() => void confirm()} className="bg-neg! text-on-neg! hover:enabled:opacity-90">
          {busy ? "Đang xóa…" : "Xóa quy tắc"}
        </Button>
      </div>
    </dialog>
  );
}

/** Dòng tổng quan đầu danh sách: chỉ đếm số API đã trả (mã đang giữ, quy tắc đã đạt, gần đạt, mã chưa có quy tắc). */
function Summary({ data }: { data: PaperRulesOverview }) {
  const rules = data.positions.flatMap((p) => p.rules);
  const items: [string, number][] = [
    ["mã đang giữ", data.positions.length],
    ["quy tắc đã đạt", rules.filter((r) => r.met).length],
    ["quy tắc gần đạt", rules.filter((r) => !r.met && r.near).length],
    ["mã chưa có quy tắc", data.positions.filter((p) => p.rules.length === 0).length],
  ];
  return (
    <ul aria-label="Tổng quan quy tắc bán" className="m-0 flex list-none flex-wrap gap-x-5 gap-y-1 p-0 text-xs text-muted">
      {items.map(([label, n]) => (
        <li key={label}><span className={cx("font-mono text-sm font-semibold tabular-nums", n > 0 ? "text-fg" : "text-muted")}>{fmtInt(n)}</span> {label}</li>
      ))}
    </ul>
  );
}

function RulesSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-3">
      {[0, 1].map((i) => <div key={i} className="h-28 animate-pulse rounded-lg border border-line bg-sunken" />)}
      <span className="sr-only">Đang tải quy tắc bán…</span>
    </div>
  );
}
