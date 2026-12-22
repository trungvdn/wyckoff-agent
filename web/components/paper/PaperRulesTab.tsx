"use client";

// Tab Quy tắc bán của thẻ Đặt lệnh (docs/paper-trading.md#tab-quy-tắc-bán): mọi mã đang giữ của tài khoản đang chọn
// (`?tai-khoan=`), mỗi mã một thẻ có vị thế, quy tắc, trạng thái Đạt / Gần đạt / Chưa đạt và mức kích hoạt; thêm, sửa (hộp
// PaperRuleDialog điền sẵn thông số), xóa (hộp xác nhận ghi rõ mã và quy tắc). Trạng thái do server chấm (`evaluate_rule`,
// ngưỡng gần đạt `NEAR_RULE_PCT`), giao diện chỉ hiển thị. Hệ thống không tự bán, không khuyên bán (mục Nguyên tắc).
// Danh sách tối giản (accordion): mỗi mã một hàng một dòng (mã, khối lượng và giá vốn; trạng thái quan trọng nhất: thẻ Đạt
// Chốt lãi / Đạt Chốt lỗ, hoặc "Đang theo dõi (N quy tắc)", hoặc "Chưa thiết lập" và nút Thiết lập; mũi tên), bấm hàng thì xổ
// danh sách quy tắc mỗi quy tắc một dòng (chip trạng thái, tên, giá kích hoạt, lãi lỗ dự kiến, Sửa, Xóa), đạt thì nổi bật.
// Mã Đạt hoặc Gần đạt mở sẵn, còn lại thu gọn; mở nhiều hàng cùng lúc được. Hàng xếp theo trạng thái quy tắc (Đạt, Gần
// đạt, Chưa đạt, Chưa có quy tắc; cùng nhóm theo mã), không theo lãi lỗ; một thanh lọc Tất cả / Đạt, Gần đạt / Đang theo
// dõi / Chưa có quy tắc (`Segmented`) chạy trên dữ liệu đã tải.
import { ArrowDownRight, ChevronDown, Pencil, Plus, ShieldAlert, Trash2, TrendingUp } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { StatusChip } from "@/components/portfolio/RulesPanel";
import { errMessage } from "@/components/portfolio/orderFormBits";
import { Button } from "@/components/ui/Button";
import { Card, cx } from "@/components/ui/Card";
import { HelpTip } from "@/components/ui/HelpTip";
import { deletePaperRule, getPaperRulesOverview } from "@/lib/api";
import { fmtBoardPrice, fmtDate, fmtInt, fmtPnl, fmtRate } from "@/lib/format";
import { ruleThresholdText } from "@/lib/today";
import type { PaperRulesOverview, PaperRulesPosition, RuleItem } from "@/lib/types";
import { exitPnlVnd } from "./estimate";
import { pnlTone } from "./labels";
import { PaperRuleDialog } from "./lazyDialogs";
import { Segmented } from "./ui/Filters";

type Editing = { symbol: string; rule: RuleItem | null };
type Filter = "all" | "hit" | "watch" | "none";

const FILTERS: { id: Filter; label: string; empty: string }[] = [
  { id: "all", label: "Tất cả", empty: "" },
  { id: "hit", label: "Đạt / Gần đạt", empty: "Chưa có mã nào có quy tắc đạt hoặc gần đạt." },
  { id: "watch", label: "Đang theo dõi", empty: "Chưa có mã nào đang theo dõi: mọi mã có quy tắc đều đã đạt hoặc gần đạt." },
  { id: "none", label: "Chưa có quy tắc", empty: "Mã nào đang giữ cũng đã có quy tắc bán." },
];

/** Nhóm sắp xếp: 0 có quy tắc Đạt, 1 Gần đạt, 2 có quy tắc nhưng Chưa đạt, 3 chưa có quy tắc. */
function rankOf(p: PaperRulesPosition): number {
  if (p.rules.length === 0) return 3;
  if (p.rules.some((r) => r.met)) return 0;
  return p.rules.some((r) => r.near) ? 1 : 2;
}

function matches(p: PaperRulesPosition, f: Filter): boolean {
  const rank = rankOf(p);
  return f === "all" || (f === "hit" ? rank <= 1 : f === "watch" ? rank === 2 : rank === 3);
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
  // Hàng đã bấm mở hoặc đóng (theo tài khoản); chưa bấm thì Đạt, Gần đạt mở sẵn, còn lại thu gọn
  const [toggled, setToggled] = useState<{ key: string; open: Record<string, boolean> }>({ key, open: {} });
  const isOpen = (p: PaperRulesPosition) => (toggled.key === key ? toggled.open[p.symbol] : undefined) ?? rankOf(p) <= 1;
  const toggle = (p: PaperRulesPosition) =>
    setToggled((cur) => ({ key, open: { ...(cur.key === key ? cur.open : {}), [p.symbol]: !isOpen(p) } }));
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
    hit: positions.filter((p) => matches(p, "hit")).length,
    watch: positions.filter((p) => matches(p, "watch")).length,
    none: positions.filter((p) => matches(p, "none")).length,
  };

  return (
    <Card labelledBy="paper-rules-tab-h" aria-busy={!fresh || undefined}>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <div className="flex items-center gap-1.5">
          <h2 id="paper-rules-tab-h" className="m-0 text-base font-semibold">Quy tắc bán của mã đang nắm giữ</h2>
          <HelpTip term="Quy tắc bán" icon>
            Quy tắc chấm theo giá vốn của tài khoản ảo và giá đóng cửa. Gần đạt khi giá còn cách mức kích hoạt không quá {fmtRate(data?.near_pct ?? null)}.
            Hệ thống chỉ báo trạng thái và gửi thông báo khi quy tắc chuyển sang Gần đạt hoặc Đạt; không tự bán, bạn tự quyết định và đặt lệnh.
          </HelpTip>
        </div>
        {data?.positions[0]?.as_of && <span className="text-xs text-muted">Theo giá đóng cửa phiên {fmtDate(data.positions[0].as_of)}</span>}
      </div>
      {readOnly && <p role="status" className="m-0 rounded-md border border-line bg-sunken px-3 py-2 text-xs text-muted">Tài khoản giải đã đóng, quy tắc chỉ còn xem.</p>}
      {data && data.positions.length > 0 && (
        <div><Segmented label="Lọc mã đang nắm giữ" value={filter} onChange={(f) => setPicked({ key, filter: f })}
          options={FILTERS.map((f) => ({ id: f.id, label: f.label, count: counts[f.id], hot: f.id === "hit" }))} /></div>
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
            <ul className="m-0 flex list-none flex-col divide-y divide-line overflow-hidden rounded-lg border border-line p-0" aria-label="Mã đang nắm giữ, xếp theo trạng thái quy tắc">
              {shown.map((p) => (
                <PositionRow key={p.symbol} p={p} max={data.max} current={p.symbol === symbol} locked={locked}
                  open={isOpen(p)} onToggle={() => toggle(p)}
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
          quantity={data.positions.find((x) => x.symbol === editing.symbol)?.quantity ?? null}
          onSaved={() => { const s = editing.symbol; setEditing(null); done(s); }} />
      )}
      {removing && (
        <ConfirmRemove symbol={removing.symbol} rule={removing.rule} account={account}
          onClose={() => setRemoving(null)} onDone={() => { const s = removing.symbol; setRemoving(null); done(s); }} />
      )}
    </Card>
  );
}

/** Mức kích hoạt bằng giá của quy tắc (nghìn đồng): chỉ quy tắc tính theo giá hoặc % và mã đã giữ; quy tắc giai đoạn, số
 *  phiên, khối lượng không có giá nên không vẽ lên thanh. */
function triggerOf(r: RuleItem, held: boolean): number | null {
  if (!held || r.error || r.note || (r.now_type !== "price" && r.now_type !== "pct")) return null;
  return r.trigger ?? r.threshold;
}

/** Điều kiện ngắn của quy tắc theo % (thông số người dùng đặt, không phải số tính lại): `-5%`, `+10%`, `-10% từ đỉnh`;
 *  loại khác trả null (tên quy tắc đã là điều kiện). */
function conditionOf(r: RuleItem): string | null {
  if (r.value == null) return null;
  if (r.kind === "loss_pct") return `-${fmtRate(Math.abs(r.value))}`;
  if (r.kind === "profit_pct") return `+${fmtRate(Math.abs(r.value))}`;
  if (r.kind === "trailing_pct") return `giảm ${fmtRate(Math.abs(r.value))} từ đỉnh`;
  if (r.kind === "pl_below") return `Lãi < ${fmtRate(r.value)}`;
  return null;
}

/**
 * Chiều so sánh của mức kích hoạt theo `trigger_mode` do server trả: `up` (chốt lãi theo % giá vốn) đạt khi giá đóng cửa
 * từ mức đó trở lên (≥); `down` (lỗ quá %, giảm từ đỉnh) đạt khi từ mức đó trở xuống (≤); `below` (dưới đường, dưới giá tự
 * nhập, lãi dưới) khi thấp hơn (<). Ghi kèm giá để quy tắc chốt lãi kiểu giảm từ đỉnh (đạt khi giá giảm) không bị đọc nhầm
 * là "chốt lãi đạt dù giá dưới mức kích hoạt".
 */
const TRIGGER_OP: Record<string, string> = { up: "≥", down: "≤", below: "<" };

/** Lãi lỗ tạm tính nếu bán cả vị thế ở mức kích hoạt (chưa trừ phí, thuế bán); thiếu giá vốn hay giá kích hoạt thì null. */
function exitPnl(r: RuleItem, p: PaperRulesPosition): number | null {
  const t = triggerOf(r, p.held);
  return t == null || p.avg_cost == null || p.quantity <= 0 ? null : exitPnlVnd(t, p.avg_cost, p.quantity);
}

/** Tên ngắn của quy tắc: loại theo % thì `Chốt lãi +10%`, `Chốt lỗ -5%`; loại khác giữ tên server đặt. */
function ruleName(r: RuleItem): string {
  const cond = conditionOf(r);
  return cond ? `${r.side === "profit" ? "Chốt lãi" : "Chốt lỗ"} ${cond}` : r.label;
}

/**
 * Trạng thái quan trọng nhất của mã ở hàng thu gọn: có quy tắc đạt thì một thẻ `Đạt Chốt lãi` / `Đạt Chốt lỗ` (quy tắc đạt
 * đầu tiên, server đã xếp vừa đạt, đạt lên trước); chưa đạt thì chữ xám `Đang theo dõi (N quy tắc)`, kèm `Gần đạt` vàng khi
 * có quy tắc gần đạt; chưa có quy tắc thì `Chưa thiết lập` và nút `+ Thiết lập`.
 */
function RowStatus({ p, locked, onAdd }: { p: PaperRulesPosition; locked: boolean; onAdd: () => void }) {
  const met = p.rules.find((r) => r.met);
  if (met) {
    const profit = met.side === "profit";
    const Icon = profit ? TrendingUp : ShieldAlert;
    return (
      <span className={cx("inline-flex max-w-full items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap",
        profit ? "border-pos/40 bg-pos/20 text-pos" : "border-neg/40 bg-neg/20 text-neg")} title={met.label}>
        <Icon aria-hidden="true" className="size-3.5 flex-none" />
        Đạt {profit ? "Chốt lãi" : "Chốt lỗ"}
      </span>
    );
  }
  if (p.rules.length > 0) {
    const near = p.rules.some((r) => r.near);
    return (
      <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 text-xs text-muted">
        <span className="whitespace-nowrap">Đang theo dõi</span>
        <span className="whitespace-nowrap tabular-nums">({fmtInt(p.rules.length)} quy tắc)</span>
        {near && <span className="font-semibold whitespace-nowrap text-event">· Gần đạt</span>}
      </span>
    );
  }
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      <span className="hidden text-xs whitespace-nowrap text-faint @sm:inline">Chưa thiết lập</span>
      {!locked && (
        <button type="button" onClick={onAdd} aria-label={`Thiết lập quy tắc bán cho ${p.symbol}`}
          className="pointer-events-auto inline-flex h-7 flex-none cursor-pointer items-center gap-1 rounded-md border border-dashed border-pos/40 bg-transparent px-2.5 text-xs font-semibold whitespace-nowrap text-pos transition-colors hover:bg-pos-soft focus-visible:outline-2 focus-visible:outline-pos">
          <Plus aria-hidden="true" className="size-3.5" strokeWidth={2.25} /> Thiết lập
        </button>
      )}
    </span>
  );
}

/**
 * Một mã: hàng thu gọn một dòng 3 phần (trái: mã, khối lượng và giá vốn; giữa: trạng thái quan trọng nhất; phải: mũi tên),
 * bấm hàng thì xổ danh sách quy tắc. Nút phủ cả hàng (aria-expanded) nằm sau nội dung; nút mã và "+ Thiết lập" nổi lên
 * trên để bấm được mà không lồng nút trong nút.
 */
function PositionRow({ p, max, current, locked, open, onToggle, onSymbol, onSell, onAdd, onEdit, onRemove }: {
  p: PaperRulesPosition;
  max: number;
  current: boolean;
  locked: boolean;
  open: boolean;
  onToggle: () => void;
  onSymbol: (s: string) => void;
  onSell: (s: string) => void;
  onAdd: () => void;
  onEdit: (r: RuleItem) => void;
  onRemove: (r: RuleItem) => void;
}) {
  const full = p.rules.length >= max;
  const headId = `paper-rules-${p.symbol}`;
  const panelId = `${headId}-panel`;
  const fullId = `${headId}-full`;
  const met = p.rules.find((r) => r.met);
  return (
    <li className={cx("@container border-l-2", open ? (met ? (met.side === "profit" ? "border-l-pos" : "border-l-neg") : "border-l-line-strong") : current ? "border-l-pos/60" : "border-l-transparent")}>
      <div className="relative">
        <button type="button" onClick={onToggle} aria-expanded={open} aria-controls={panelId}
          aria-label={`${p.symbol}: ${open ? "thu gọn" : "xem"} quy tắc bán`}
          className="absolute inset-0 z-0 cursor-pointer border-0 bg-transparent hover:bg-raised/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-pos" />
        <div className="pointer-events-none relative z-10 grid min-h-14 grid-cols-[minmax(6.5rem,1fr)_minmax(0,1.3fr)_auto] items-center gap-x-4 py-2 pr-3 pl-4">
          <div className="flex min-w-0 flex-col gap-0.5">
            <h3 id={headId} className="m-0 leading-none">
              <button type="button" onClick={() => onSymbol(p.symbol)} aria-label={`${p.symbol}: chọn mã ở khung Đặt lệnh`}
                className="pointer-events-auto cursor-pointer rounded border-0 bg-transparent p-0 font-mono text-[15px] font-bold tracking-wide text-fg hover:text-pos focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pos">
                {p.symbol}
              </button>
            </h3>
            <span className="text-xs text-muted tabular-nums">
              <span className="whitespace-nowrap">{fmtInt(p.quantity)} cp</span> · <span className="whitespace-nowrap">Vốn <span className="font-mono">{fmtBoardPrice(p.avg_cost)}</span></span>
            </span>
          </div>
          <div className="flex min-w-0 items-center"><RowStatus p={p} locked={locked} onAdd={onAdd} /></div>
          <ChevronDown aria-hidden="true" className={cx("size-5 flex-none text-muted transition-transform duration-150", open && "rotate-180")} />
        </div>
      </div>
      {open && (
        <div id={panelId} role="region" aria-labelledby={headId} className="flex flex-col gap-2.5 border-t border-line bg-sunken/60 px-4 py-3">
          <div className="flex items-center justify-between gap-3">
            <h4 className="m-0 text-[13px] font-semibold text-fg-2">Danh sách quy tắc</h4>
            {!locked && (
              <button type="button" onClick={onAdd} disabled={full} aria-describedby={full ? fullId : undefined}
                aria-label={`Thêm quy tắc bán cho ${p.symbol}`}
                className="inline-flex h-8 flex-none cursor-pointer items-center gap-1 rounded-md bg-pos px-2.5 text-xs font-semibold whitespace-nowrap text-on-pos transition-colors hover:enabled:bg-pos-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pos disabled:cursor-not-allowed disabled:opacity-50">
                <Plus aria-hidden="true" className="size-3.5" strokeWidth={2.25} /> Thêm quy tắc
              </button>
            )}
          </div>
          {full && !locked && <span id={fullId} className="-mt-1 text-xs text-faint">Đã đủ {fmtInt(max)} quy tắc cho mã này: xóa bớt để thêm.</span>}
          {p.rules.length === 0 ? (
            <p className="m-0 rounded-lg border border-dashed border-line px-3 py-3 text-center text-[13px] text-muted">
              Chưa đặt quy tắc bán cho {p.symbol}. Thêm mức Chốt lỗ hoặc Chốt lãi để hệ thống báo khi giá chạm.
            </p>
          ) : (
            <ul className="m-0 flex list-none flex-col gap-1.5 p-0" aria-label={`Quy tắc bán của ${p.symbol}`}>
              {p.rules.map((x) => (
                <RuleLine key={x.key} r={x} p={p} groupReady={p.exit[x.side].ready} locked={locked}
                  onEdit={() => onEdit(x)} onRemove={() => onRemove(x)} />
              ))}
            </ul>
          )}
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 pt-1 text-xs">
            <span className="text-muted tabular-nums">
              Khả dụng <span className="font-mono text-fg-2">{fmtInt(p.available)}/{fmtInt(p.quantity)} cp</span>
              {" · "}Lãi lỗ tạm tính <span className={cx("font-mono", pnlTone(p.pnl_vnd))}>{fmtPnl(p.pnl_vnd)}</span>
            </span>
            {!locked && (
              <button type="button" onClick={() => onSell(p.symbol)} aria-label={`Đặt lệnh Bán ${p.symbol}: chuyển khung Đặt lệnh sang chiều Bán`}
                className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-md border border-neg-dim bg-neg-soft px-2.5 font-semibold whitespace-nowrap text-neg transition-[filter] hover:brightness-125 focus-visible:outline-2 focus-visible:outline-pos">
                <ArrowDownRight aria-hidden="true" className="size-3.5" strokeWidth={2} /> Đặt lệnh Bán
              </button>
            )}
          </div>
        </div>
      )}
    </li>
  );
}

/**
 * Một quy tắc một dòng: chip trạng thái, tên ngắn, `Giá: 52.14` và Lãi/Lỗ dự kiến (bán cả vị thế ở mức đó, chưa trừ phí,
 * thuế bán), Sửa / Xóa cuối dòng. Đạt: nền màu nhạt và viền trái 3px theo chiều (xanh chốt lãi, đỏ cắt lỗ); chưa đạt: nền
 * tối, chữ dịu. Thẻ hẹp thì phần số xuống dòng dưới tên, không đè chữ.
 */
function RuleLine({ r, p, groupReady, locked, onEdit, onRemove }: {
  r: RuleItem;
  p: PaperRulesPosition;
  groupReady: boolean;
  locked: boolean;
  onEdit: () => void;
  onRemove: () => void;
}) {
  const profit = r.side === "profit";
  const pnl = exitPnl(r, p);
  const price = p.held ? ruleThresholdText(r, fmtBoardPrice) : "—";
  const op = p.held && r.trigger != null && r.trigger_mode ? TRIGGER_OP[r.trigger_mode] : null;
  return (
    <li className={cx("flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 rounded-md border-l-[3px] py-2 pr-1.5 pl-3",
      r.met ? (profit ? "border-l-pos bg-pos-soft" : "border-l-neg bg-neg-soft") : "border-l-line-strong bg-surface/60")}>
      <span className="flex min-w-[9rem] flex-1 items-center gap-2.5">
        <span className="flex-none"><StatusChip rule={r} groupReady={groupReady} short /></span>
        <span className={cx("min-w-0 truncate text-[13px]", r.met ? "font-semibold text-fg" : "text-fg-2")} title={r.label}>{ruleName(r)}</span>
      </span>
      {/* Số và Sửa / Xóa đi cùng nhau: thẻ hẹp thì cả cụm xuống dòng dưới tên, căn phải */}
      <span className="ml-auto flex flex-none items-center gap-2">
        <span className={cx("flex items-center gap-2 font-mono text-xs whitespace-nowrap tabular-nums", r.met ? "text-fg" : "text-muted")}
          title="Lãi/Lỗ dự kiến nếu bán cả vị thế ở giá kích hoạt, chưa trừ phí, thuế bán">
          <span title={op ? `Đạt khi giá đóng cửa ${op} ${price}` : undefined}>Giá{op ? ` ${op} ` : ": "}<span className={r.met ? "font-semibold" : undefined}>{price}</span></span>
          <span aria-hidden="true" className="text-faint">|</span>
          <span className={pnl == null ? undefined : pnlTone(pnl)}>{pnl == null ? "—" : fmtPnl(pnl)}</span>
        </span>
        <RuleActions rule={r} symbol={p.symbol} locked={locked} compact onEdit={onEdit} onRemove={onRemove} />
      </span>
    </li>
  );
}

/** Nút Sửa, Xóa; `compact`: chỉ biểu tượng (thẻ quy tắc), tên đầy đủ ở aria-label và title. */
function RuleActions({ rule, symbol, locked, compact = false, onEdit, onRemove }: { rule: RuleItem; symbol: string; locked: boolean; compact?: boolean; onEdit: () => void; onRemove: () => void }) {
  if (locked) return null;
  const btn = cx("inline-flex cursor-pointer items-center justify-center gap-1 rounded-md text-xs font-medium text-muted transition-colors hover:bg-raised focus-visible:outline-2 focus-visible:outline-pos",
    compact ? "size-8" : "h-9 min-w-9 px-2");
  return (
    <div className="flex flex-none items-center justify-end gap-0.5">
      <button type="button" onClick={onEdit} className={cx(btn, "hover:text-fg")} aria-label={`Sửa quy tắc ${rule.label} của ${symbol}`} title={compact ? "Sửa" : undefined}>
        <Pencil aria-hidden="true" className="size-3.5" />{!compact && " Sửa"}
      </button>
      <button type="button" onClick={onRemove} className={cx(btn, "hover:text-neg")} aria-label={`Xóa quy tắc ${rule.label} của ${symbol}`} title={compact ? "Xóa" : undefined}>
        <Trash2 aria-hidden="true" className="size-3.5" />{!compact && " Xóa"}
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

function RulesSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-3">
      {[0, 1].map((i) => <div key={i} className="h-16 animate-pulse rounded-lg border border-line bg-sunken" />)}
      <span className="sr-only">Đang tải quy tắc bán…</span>
    </div>
  );
}
