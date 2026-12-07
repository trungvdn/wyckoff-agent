"use client";

// Tab Quy tắc bán của thẻ Đặt lệnh (docs/paper-trading.md#tab-quy-tắc-bán): mọi mã đang giữ của tài khoản đang chọn
// (`?tai-khoan=`), mỗi mã một thẻ có vị thế, quy tắc, trạng thái Đạt / Gần đạt / Chưa đạt và mức kích hoạt; thêm, sửa (hộp
// PaperRuleDialog điền sẵn thông số), xóa (hộp xác nhận ghi rõ mã và quy tắc). Trạng thái do server chấm (`evaluate_rule`,
// ngưỡng gần đạt `NEAR_RULE_PCT`), giao diện chỉ hiển thị. Hệ thống không tự bán, không khuyên bán (mục Nguyên tắc).
// Bảng thu gọn mở rộng khi bấm (accordion): mỗi mã một hàng 5 cột (mã và vốn, thị giá và lãi lỗ, quy tắc và mức kích hoạt,
// trạng thái và khoảng cách, mũi tên), bấm hàng thì xổ ngăn chi tiết có danh sách quy tắc (Sửa, Xóa) và thanh hành động.
// Mã Đạt hoặc Gần đạt mở sẵn, còn lại thu gọn; mở nhiều hàng cùng lúc được. Hàng xếp theo trạng thái quy tắc (Đạt, Gần
// đạt, Chưa đạt, Chưa có quy tắc; cùng nhóm theo mã), không theo lãi lỗ; một thanh lọc Tất cả / Đạt, Gần đạt / Đang theo
// dõi / Chưa có quy tắc (`Segmented`) chạy trên dữ liệu đã tải.
import { ArrowDown, ArrowDownRight, ArrowUp, ChevronDown, Pencil, Plus, ShieldAlert, Trash2, TrendingUp } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { StatusChip } from "@/components/portfolio/RulesPanel";
import { errMessage } from "@/components/portfolio/OrderTicket";
import { Button } from "@/components/ui/Button";
import { Card, cx } from "@/components/ui/Card";
import { HelpTip } from "@/components/ui/HelpTip";
import { deletePaperRule, getPaperRulesOverview } from "@/lib/api";
import { fmtBoardPrice, fmtDate, fmtInt, fmtPct2, fmtPnl, fmtRate } from "@/lib/format";
import { ruleThresholdText } from "@/lib/today";
import type { PaperRulesOverview, PaperRulesPosition, RuleItem } from "@/lib/types";
import { pnlTone } from "./labels";
import { PaperRuleDialog } from "./PaperRuleDialog";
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

/** Quy tắc đại diện của mã ở hàng thu gọn: server đã xếp quy tắc (vừa đạt, đạt, gần đạt, rồi theo độ gần ngưỡng). */
const primaryOf = (p: PaperRulesPosition): RuleItem | undefined => p.rules[0];

/** % của mức kích hoạt so với giá hiện tại: cao hơn giá (phải tăng tới) xanh với mũi tên lên, thấp hơn (phải giảm tới) đỏ
 *  với mũi tên xuống, bằng 0 thì xám. */
function GapPct({ gap }: { gap: number }) {
  const up = gap > 0;
  const down = gap < 0;
  const Icon = up ? ArrowUp : ArrowDown;
  return (
    <span title="Mức kích hoạt so với giá hiện tại"
      className={cx("inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 font-mono text-[11px] leading-4 font-semibold tabular-nums",
        up ? "bg-pos/10 text-pos" : down ? "bg-neg/10 text-neg" : "bg-sunken text-muted")}>
      {(up || down) && <Icon aria-hidden="true" className="size-3" strokeWidth={2.5} />}
      {fmtPct2(gap)}
    </span>
  );
}

/** Thẻ quy tắc có màu: chốt lãi xanh ngọc với mũi tên lên, cắt lỗ đỏ với lá chắn; nhãn là tên quy tắc do server đặt. */
function RulePill({ r }: { r: RuleItem }) {
  const profit = r.side === "profit";
  const Icon = profit ? TrendingUp : ShieldAlert;
  return (
    <span title={r.label} className={cx("inline-flex min-w-0 items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-semibold",
      profit ? "border-pos/25 bg-pos/10 text-pos" : "border-neg/25 bg-neg/10 text-neg")}>
      <Icon aria-hidden="true" className="size-3.5 shrink-0" />
      <span className="truncate">{r.label}</span>
    </span>
  );
}

/** Một mã: hàng thu gọn 5 cột; bấm hàng thì xổ ngăn chi tiết. Nút phủ cả hàng (aria-expanded) nằm sau nội dung, riêng nút
 *  mã và "+ Tạo quy tắc" nổi lên trên để bấm được mà không lồng nút trong nút. */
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
  const r = primaryOf(p);
  const groupReady = r ? p.exit[r.side].ready : false;
  const gap = r && !r.met && r.gap_pct != null ? Math.abs(r.gap_pct) : null;
  const progress = r ? (r.met ? 100 : gap != null ? Math.max(0, Math.min(100, 100 - gap)) : 0) : 0;
  // Thanh hành trình: chốt lãi xanh ngọc đậm dần, cắt lỗ từ vàng sang đỏ; khoảng cách dương là giá còn phải đi tới mức kích hoạt
  const hot = !!r && r.near && !r.met;   // gần đạt: nhấn vàng thay cho xanh
  const barTone = r?.side === "loss" ? "from-event to-neg" : "from-pos-dim to-pos";
  return (
    <li className={cx("@container border-l-2", open ? (hot ? "border-l-event" : "border-l-pos") : current ? "border-l-pos/60" : "border-l-transparent")}>
      <div className="relative">
        <button type="button" onClick={onToggle} aria-expanded={open} aria-controls={panelId}
          aria-label={`${p.symbol}: ${open ? "thu gọn" : "xem chi tiết"} quy tắc bán`}
          className="absolute inset-0 z-0 cursor-pointer border-0 bg-transparent hover:bg-raised/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-pos" />
        <div className="pointer-events-none relative z-10 grid min-h-16 grid-cols-2 items-center gap-x-4 gap-y-2 py-2.5 pr-12 pl-4 @xl:grid-cols-[minmax(0,1.15fr)_minmax(0,0.8fr)_minmax(0,1.25fr)_minmax(0,1.6fr)]">
          <div className="flex min-w-0 flex-col gap-0.5">
            <h3 id={headId} className="m-0 leading-none">
              <button type="button" onClick={() => onSymbol(p.symbol)} aria-label={`${p.symbol}: chọn mã ở khung Đặt lệnh`}
                className="pointer-events-auto cursor-pointer rounded border-0 bg-transparent p-0 font-mono text-base font-bold tracking-wide text-fg hover:text-pos focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pos">
                {p.symbol}
              </button>
            </h3>
            <span className="text-xs text-muted tabular-nums">{fmtInt(p.quantity)} cp • Giá vốn {fmtBoardPrice(p.avg_cost)}</span>
          </div>
          <div className="flex min-w-0 flex-col items-end gap-0.5 text-right @xl:items-start @xl:text-left">
            <span className="font-mono text-[15px] font-semibold text-fg tabular-nums">{fmtBoardPrice(p.close)}</span>
            <span className={cx("font-mono text-xs tabular-nums", pnlTone(p.pnl_vnd))}>{fmtPct2(p.pnl_pct)}</span>
          </div>
          <div className="flex min-w-0 flex-col items-start gap-1">
            {r ? (
              <>
                <RulePill r={r} />
                <span className="flex items-baseline gap-2">
                  <span className="font-mono text-base leading-5 font-bold text-fg tabular-nums" title="Giá kích hoạt">
                    {p.held ? ruleThresholdText(r, fmtBoardPrice) : "—"}
                  </span>
                  {p.held && r.gap_pct != null && <GapPct gap={r.gap_pct} />}
                  {p.rules.length > 1 && <span className="text-[11px] whitespace-nowrap text-muted">+{p.rules.length - 1} quy tắc khác</span>}
                </span>
              </>
            ) : (
              <span className="rounded bg-sunken px-2.5 py-1 text-xs text-faint">Chưa thiết lập</span>
            )}
          </div>
          <div className="flex min-w-0 flex-col gap-1 @xl:w-40">
            {r ? (
              <>
                <span className="flex items-center justify-between gap-2">
                  <StatusChip rule={r} groupReady={groupReady} short />
                  {gap != null && <span className="font-mono text-xs whitespace-nowrap text-fg-2 tabular-nums">Còn {fmtPct2(gap)}</span>}
                </span>
                <span aria-hidden="true" className="block h-1.5 w-full overflow-hidden rounded-full bg-line">
                  <span className={cx("block h-full rounded-full bg-linear-to-r", barTone)} style={{ width: `${progress}%` }} />
                </span>
              </>
            ) : <span className="text-xs text-faint">—</span>}
          </div>
        </div>
        <ChevronDown aria-hidden="true" className={cx("pointer-events-none absolute top-1/2 right-3 z-10 size-4 -translate-y-1/2 text-muted transition-transform duration-150", open && "rotate-180")} />
      </div>
      {open && (
        <div id={panelId} role="region" aria-labelledby={headId} className="flex flex-col gap-3 border-t border-line bg-sunken/60 p-4">
          <dl className="m-0 grid grid-cols-2 gap-2">
            <Fact label="KL tổng / khả dụng" value={`${fmtInt(p.quantity)} / ${fmtInt(p.available)} cp`} />
            <Fact label="Lãi lỗ tạm tính" value={fmtPnl(p.pnl_vnd)} tone={pnlTone(p.pnl_vnd)} />
          </dl>
          {p.rules.length === 0 ? (
            <p className="m-0 text-[13px] text-muted">Chưa đặt quy tắc bán cho {p.symbol}.</p>
          ) : (
            <ul className={cx("m-0 flex list-none flex-col gap-1.5 rounded-xl border p-2", hot ? "border-event/30 bg-event/5" : "border-pos/25 bg-pos/5")}
              aria-label={`Quy tắc bán của ${p.symbol}`}>
              {p.rules.map((x) => (
                <RuleRow key={x.key} r={x} symbol={p.symbol} held={p.held} groupReady={p.exit[x.side].ready} locked={locked}
                  onEdit={() => onEdit(x)} onRemove={() => onRemove(x)} />
              ))}
            </ul>
          )}
          {!locked && (
            <div role="group" aria-label={`Thao tác với ${p.symbol}`} className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={onAdd} disabled={full} aria-describedby={full ? fullId : undefined}
                aria-label={`Thêm quy tắc bán cho ${p.symbol}`}
                className={cx(ACTION, p.rules.length === 0 ? "border-pos/40 bg-transparent text-pos hover:enabled:bg-pos-soft" : "border-line-strong bg-transparent text-fg hover:enabled:border-muted hover:enabled:bg-raised")}>
                <Plus aria-hidden="true" className="size-4" strokeWidth={2} /> {p.rules.length === 0 ? "Thiết lập quy tắc" : "Thêm quy tắc"}
              </button>
              <button type="button" onClick={() => onSell(p.symbol)} aria-label={`Đặt lệnh Bán ${p.symbol}: chuyển khung Đặt lệnh sang chiều Bán`}
                className={cx(ACTION, "border-neg-dim bg-neg-soft text-neg hover:brightness-125")}>
                <ArrowDownRight aria-hidden="true" className="size-4" strokeWidth={2} /> Đặt lệnh Bán
              </button>
              {full && <span id={fullId} className="text-xs text-faint">Đã đủ {fmtInt(max)} quy tắc cho mã này: xóa bớt để thêm.</span>}
            </div>
          )}
        </div>
      )}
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
      <div className="flex min-w-0 flex-col rounded-lg border border-line bg-surface px-3 py-1.5 @lg:items-end">
        <span className="text-[11px] leading-4 text-muted">Mức kích hoạt</span>
        <span className="flex items-center gap-2 font-mono text-sm font-semibold text-fg tabular-nums">
          {held ? ruleThresholdText(r, fmtBoardPrice) : "—"}
          {held && r.gap_pct != null && <GapPct gap={r.gap_pct} />}
        </span>
        {r.met && r.since && <span className="text-[11px] text-muted">đạt từ {fmtDate(r.since)}</span>}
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

function RulesSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-3">
      {[0, 1].map((i) => <div key={i} className="h-16 animate-pulse rounded-lg border border-line bg-sunken" />)}
      <span className="sr-only">Đang tải quy tắc bán…</span>
    </div>
  );
}
