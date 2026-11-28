"use client";

// Trang danh mục: hai thẻ Đang giữ (tổng quan, bảng các mã, thẻ trên điện thoại, quy tắc bán của mã đang chọn, nút chốt) và
// Đã chốt (lịch sử chốt lãi, chốt lỗ, #61). Mọi con số lấy từ API; giao diện chỉ định dạng và sắp xếp.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState, useTransition } from "react";
import { Banner } from "@/components/dashboard/Banner";
import { StatusPill } from "@/components/layout/Header";
import { SetStatus } from "@/components/layout/StatusContext";
import { Button } from "@/components/ui/Button";
import { Card, cx } from "@/components/ui/Card";
import { BAR_BUTTON, ExportLink } from "@/components/forward/ForwardTestView";
import { PlusIcon } from "@/components/ui/Icons";
import { EXPORT_HREF } from "@/lib/api";
import { fmtDate, fmtInt, fmtMillion, fmtPct2, fmtPrice } from "@/lib/format";
import { ACCOUNT_NOTIFY_HREF, symbolHref } from "@/lib/market";
import type { ClosedHoldings, HoldingOk, HoldingRow, LevelRef, Portfolio, RuleItem } from "@/lib/types";
import { AlertDialog, AlertToggle } from "./AlertControls";
import { AttachSetsDialog } from "./AttachSetsDialog";
import { BrokerSyncDialog } from "./BrokerSync";
import { BuyDialog, BuyLog } from "./BuyMore";
import { CloseButtons, CloseDialog, ClosedHistory, type CloseSide } from "./ClosedHistory";
import { HoldingDialog, type DialogValue } from "./HoldingDialog";
import { RuleDialog } from "./RuleDialog";
import { AttentionIcon, RuleBadges, RulesInline, RulesPanel, attentionTint, ruleCount } from "./RulesPanel";

const signColor = (x: number | null | undefined) => (x == null || x === 0 ? "text-muted" : x < 0 ? "text-neg" : "text-pos");
const isOk = (r: HoldingRow): r is HoldingOk => r.error === null;

/** Tên mức trong bảng. Hỗ trợ nằm trên giá (hoặc kháng cự nằm dưới giá) nghĩa là giá đã ra khỏi range đó. */
function levelTitle(l: LevelRef, side: "below" | "above"): string {
  if (l.kind === "invalidate") return l.breached ? "Vô hiệu (đã thủng)" : "Vô hiệu";
  if (l.kind === "confirm") return "Xác nhận";
  if (l.kind === "support") return side === "above" ? "Hỗ trợ của range cũ" : "Hỗ trợ";
  return side === "below" ? "Kháng cự của range cũ" : "Kháng cự";
}

export function LevelCell({ level, side }: { level: LevelRef | null; side: "below" | "above" }) {
  if (!level) return <><div className="text-muted">Chưa có mức</div><div className="font-mono">—</div></>;
  return (
    <>
      <div className={level.breached ? "text-event" : "text-muted"}>{levelTitle(level, side)}</div>
      <div className="font-mono whitespace-nowrap tabular-nums">{fmtPrice(level.price)} · {fmtPct2(level.pct)}</div>
    </>
  );
}

function SummaryTile({ title, value, note, color, noteMono }: { title: string; value: string; note: string; color?: string; noteMono?: boolean }) {
  return (
    <div className="min-w-0 rounded-xl border border-line bg-surface px-3.5 py-3 sm:px-5 sm:py-4">
      <div className="text-[13px] text-muted">{title}</div>
      <div className={cx("font-mono text-[22px] font-semibold tabular-nums sm:text-2xl", color)}>{value}</div>
      <div className={cx("text-xs", noteMono ? "font-mono tabular-nums" : "", color ?? "text-faint")}>{note}</div>
    </div>
  );
}

type SortKey = "symbol" | "day" | "pl";

function sortRows(rows: HoldingRow[], key: SortKey | null, desc: boolean): HoldingRow[] {
  if (!key) return rows; // thứ tự của server: mã có thay đổi trước, rồi theo giá trị
  const dir = desc ? -1 : 1;
  const num = (r: HoldingRow) => (isOk(r) ? (key === "day" ? r.day_pct : r.pl_pct) : null);
  return [...rows].sort((a, b) => {
    if (key === "symbol") return dir * a.symbol.localeCompare(b.symbol);
    const [x, y] = [num(a), num(b)];
    if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1; // mã lỗi luôn ở cuối
    return dir * (x - y);
  });
}

const MENU_ITEM = "flex min-h-10 w-full cursor-pointer items-center rounded-md px-3 text-left text-sm whitespace-nowrap text-fg hover:bg-raised focus-visible:bg-raised focus-visible:outline-none";

/** Nút ⋯ cuối dòng mở menu Sửa hoặc xóa / Mua thêm (#65). Menu dùng popover của trình duyệt (lớp trên cùng) nên không bị
 * khung cuộn ngang của bảng cắt; vị trí đặt theo nút, cuộn trang hay đổi cỡ cửa sổ thì đóng. */
function RowMenu({ symbol, onEdit, onBuy }: { symbol: string; onEdit: () => void; onBuy: (() => void) | null }) {
  const id = useId();
  const btn = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = pop.current;
    if (!el) return;
    const hide = () => el.hidePopover();
    const onToggle = (e: Event) => {
      if ((e as ToggleEvent).newState !== "open") {
        window.removeEventListener("scroll", hide, true);
        window.removeEventListener("resize", hide);
        return;
      }
      const r = btn.current?.getBoundingClientRect();
      if (r) {
        const below = r.bottom + 4 + el.offsetHeight <= window.innerHeight;
        el.style.top = `${below ? r.bottom + 4 : r.top - 4 - el.offsetHeight}px`;
        el.style.left = `${Math.max(8, r.right - el.offsetWidth)}px`;
      }
      el.querySelector<HTMLButtonElement>("[role=menuitem]")?.focus();
      window.addEventListener("scroll", hide, true);
      window.addEventListener("resize", hide);
    };
    el.addEventListener("toggle", onToggle);
    return () => {
      el.removeEventListener("toggle", onToggle);
      hide();
    };
  }, []);
  const pick = (fn: () => void) => () => {
    pop.current?.hidePopover();
    fn();
  };
  return (
    <>
      <button
        ref={btn}
        type="button"
        popoverTarget={id}
        aria-haspopup="menu"
        aria-label={`Thao tác với ${symbol}`}
        className="inline-grid size-11 flex-none cursor-pointer place-items-center rounded-lg text-muted hover:bg-raised hover:text-fg"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.8" /><circle cx="12" cy="12" r="1.8" /><circle cx="19" cy="12" r="1.8" /></svg>
      </button>
      <div
        ref={pop}
        id={id}
        popover="auto"
        role="menu"
        aria-label={`Thao tác với ${symbol}`}
        className="fixed inset-auto m-0 min-w-40 rounded-lg border border-line-strong bg-surface p-1 shadow-lg"
      >
        <button type="button" role="menuitem" onClick={pick(onEdit)} className={MENU_ITEM}>Sửa hoặc xóa</button>
        {onBuy && <button type="button" role="menuitem" onClick={pick(onBuy)} className={MENU_ITEM}>Mua thêm</button>}
      </div>
    </>
  );
}

const TH = "border-y border-line px-3 py-2 font-medium whitespace-nowrap";
const TD = "border-b border-line px-3 py-2.5 align-top";

function RuleButton({ row, selected, onPick, wide }: { row: HoldingRow; selected: boolean; onPick: () => void; wide?: boolean }) {
  const c = ruleCount(row);
  return (
    <button
      type="button"
      onClick={onPick}
      aria-pressed={selected}
      aria-label={`Xem quy tắc bán của ${row.symbol}: ${c.text}${c.note ? `, ${c.note}` : ""}`}
      className={cx(
        "min-h-11 cursor-pointer rounded-lg border px-2.5 py-1 transition-colors",
        wide ? "flex min-w-0 flex-1 items-center justify-between gap-2 text-sm" : "w-[84px] flex-none text-left",
        selected ? "border-pos bg-pos-soft" : "border-line-strong hover:border-muted",
      )}
    >
      {wide && <span>Quy tắc bán</span>}
      <span className={cx("font-semibold whitespace-nowrap", c.color)}>{c.text}</span>
    </button>
  );
}

function HoldingsTable({ rows, picked, onPick, onEdit, onCloseHolding, onBuy }: {
  rows: HoldingRow[];
  picked: string;
  onPick: (s: string) => void;
  onEdit: (r: HoldingRow) => void;
  onCloseHolding: (r: HoldingOk, side: CloseSide) => void;
  onBuy: (r: HoldingOk) => void;
}) {
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean } | null>(null);
  const sorted = useMemo(() => sortRows(rows, sort?.key ?? null, sort?.desc ?? false), [rows, sort]);

  function header(key: SortKey, label: string, right = false) {
    const active = sort?.key === key;
    return (
      <th scope="col" aria-sort={active ? (sort.desc ? "descending" : "ascending") : "none"} className={cx(TH, right && "text-right", key === "symbol" && "pl-5")}>
        <button
          type="button"
          onClick={() => setSort((s) => (s?.key === key ? { key, desc: !s.desc } : { key, desc: key !== "symbol" }))}
          className={cx("inline-flex cursor-pointer items-center gap-1 font-medium hover:text-fg", active && "text-fg")}
        >
          {label}
          <span aria-hidden="true" className="w-2.5">{active ? (sort.desc ? "↓" : "↑") : ""}</span>
        </button>
      </th>
    );
  }

  return (
    <div className="relative overflow-x-auto max-sm:hidden">
      <table className="w-full min-w-[1280px] border-collapse text-[13px]">
        <thead>
          <tr className="text-left text-muted">
            {header("symbol", "Mã")}
            <th scope="col" className={cx(TH, "text-right")}>SL · Giá vốn</th>
            {header("day", "Giá · Trong phiên", true)}
            {header("pl", "Lãi/lỗ", true)}
            <th scope="col" className={TH}>Giai đoạn · Pha</th>
            <th scope="col" className={TH}>Mức dưới giá</th>
            <th scope="col" className={TH}>Mức trên giá</th>
            <th scope="col" className={TH}>Quy tắc</th>
            <th scope="col" className={cx(TH, "pr-5")}><span className="sr-only">Thao tác</span></th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((r) => (
            <tr key={r.symbol} className={attentionTint(r.attention)}>
              <th scope="row" className={cx(TD, "pl-5 text-left font-normal")}>
                <span className="flex items-center gap-1.5">
                  <Link href={symbolHref(r.symbol)} className="font-mono text-sm font-semibold hover:text-pos-hover">{r.symbol}</Link>
                  <AttentionIcon kind={r.attention} />
                </span>
                <div className="text-xs whitespace-nowrap text-faint">mua {fmtDate(r.bought_on)}</div>
              </th>
              <td className={cx(TD, "text-right font-mono whitespace-nowrap tabular-nums")}>
                <div>{fmtInt(r.quantity)}</div>
                <div className="text-muted">{fmtPrice(r.cost)}</div>
              </td>
              {isOk(r) ? (
                <>
                  <td className={cx(TD, "text-right font-mono whitespace-nowrap tabular-nums")}>
                    <div>{fmtPrice(r.price)}</div>
                    <div className={signColor(r.day_pct)}>{fmtPct2(r.day_pct)}</div>
                  </td>
                  <td className={cx(TD, "text-right font-mono whitespace-nowrap tabular-nums", signColor(r.pl))}>
                    <div className="font-semibold">{fmtMillion(r.pl, true)}</div>
                    <div>{fmtPct2(r.pl_pct)}</div>
                  </td>
                  <td className={TD}>
                    <div>{r.stage}</div>
                    <div className="text-muted">{r.phase}</div>
                  </td>
                  <td className={TD}><LevelCell level={r.below} side="below" /></td>
                  <td className={TD}><LevelCell level={r.above} side="above" /></td>
                </>
              ) : (
                <td colSpan={5} className={cx(TD, "text-event")}>Không tải được dữ liệu: {r.error}</td>
              )}
              <td className={cx(TD, "py-1.5")}>
                <div className="flex items-center gap-2">
                  <RuleButton row={r} selected={r.symbol === picked} onPick={() => onPick(r.symbol)} />
                  <span className="flex flex-col items-start gap-1 empty:hidden"><RuleBadges row={r} /></span>
                  {isOk(r) && <CloseButtons symbol={r.symbol} onPick={(side) => onCloseHolding(r, side)} />}
                </div>
              </td>
              <td className="border-b border-line py-1 pr-3 pl-1 text-right align-middle whitespace-nowrap">
                <AlertToggle symbol={r.symbol} enabled={r.alerts_enabled} />
                <RowMenu symbol={r.symbol} onEdit={() => onEdit(r)} onBuy={isOk(r) ? () => onBuy(r) : null} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function HoldingCards({ rows, picked, onPick, onEdit, onAddRule, onEditRule, onAttach, onCloseHolding, onBuy }: {
  rows: HoldingRow[];
  picked: string;
  onPick: (s: string) => void;
  onEdit: (r: HoldingRow) => void;
  onAddRule: (symbol: string) => void;
  onEditRule: (r: RuleItem) => void;
  onAttach: (r: HoldingRow) => void;
  onCloseHolding: (r: HoldingOk, side: CloseSide) => void;
  onBuy: (r: HoldingOk) => void;
}) {
  return (
    <div className="flex flex-col gap-3 sm:hidden">
      {rows.map((r) => (
        <article key={r.symbol} className={cx("flex flex-col gap-1.5 rounded-xl border border-line py-2 pr-1.5 pl-3.5", attentionTint(r.attention) || "bg-surface")}>
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5">
              <Link href={symbolHref(r.symbol)} className="flex min-h-11 items-center font-mono text-base font-semibold">{r.symbol}</Link>
              <AttentionIcon kind={r.attention} />
            </span>
            <div className="flex items-center gap-1">
              {isOk(r) && <span className={cx("font-mono text-[13px] font-semibold tabular-nums", signColor(r.pl))}>{fmtMillion(r.pl, true)} · {fmtPct2(r.pl_pct)}</span>}
              <AlertToggle symbol={r.symbol} enabled={r.alerts_enabled} />
              <RowMenu symbol={r.symbol} onEdit={() => onEdit(r)} onBuy={isOk(r) ? () => onBuy(r) : null} />
            </div>
          </div>
          <div className="flex justify-between gap-2 pr-2 font-mono text-[13px] text-muted tabular-nums">
            <span>{fmtInt(r.quantity)} × {fmtPrice(r.cost)}</span>
            {isOk(r) && <span>{fmtPrice(r.price)} <span className={signColor(r.day_pct)}>{fmtPct2(r.day_pct)}</span></span>}
          </div>
          {isOk(r) ? (
            <>
              <div className="pr-2 text-fg-2">{r.stage} · {r.phase}</div>
              <div className="grid grid-cols-2 gap-2 pr-2 pb-1 text-[13px]">
                <div><LevelCell level={r.below} side="below" /></div>
                <div><LevelCell level={r.above} side="above" /></div>
              </div>
            </>
          ) : (
            <div className="pr-2 pb-1 text-event">Không tải được dữ liệu: {r.error}</div>
          )}
          <div className="flex items-center gap-2 pr-2">
            <RuleButton row={r} selected={r.symbol === picked} onPick={() => onPick(r.symbol)} wide />
            <span className="flex flex-none flex-col items-end gap-1 empty:hidden"><RuleBadges row={r} /></span>
          </div>
          {isOk(r) && <div className="pr-2 pb-1"><CloseButtons symbol={r.symbol} onPick={(side) => onCloseHolding(r, side)} /></div>}
          {r.symbol === picked && <RulesInline row={r} onAdd={() => onAddRule(r.symbol)} onEdit={onEditRule} onAttach={() => onAttach(r)} />}
        </article>
      ))}
    </div>
  );
}

function PageBar({ showStatus, children }: { showStatus: boolean; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <h1 className="m-0 w-full text-lg font-semibold sm:w-auto">Danh mục nắm giữ</h1>
      {showStatus && <StatusPill />}
      {children}
    </div>
  );
}

export function PortfolioBarLoading() {
  return <PageBar showStatus />;
}

type Tab = "holding" | "closed";

function Tabs({ tab, onTab, holding, closed }: { tab: Tab; onTab: (t: Tab) => void; holding: number; closed: ClosedHoldings | null }) {
  const items: { key: Tab; label: string; count: number | null }[] = [
    { key: "holding", label: "Đang giữ", count: holding },
    { key: "closed", label: "Đã chốt", count: closed?.rows.length ?? null },
  ];
  const pl = closed?.summary.groups.sold;
  return (
    <div role="tablist" aria-label="Nắm giữ" className="flex gap-1 overflow-x-auto border-b border-line">
      {items.map((t) => (
        <button
          key={t.key}
          type="button"
          role="tab"
          aria-selected={tab === t.key}
          onClick={() => onTab(t.key)}
          className={cx(
            "-mb-px cursor-pointer border-b-2 bg-transparent px-3 py-2 text-[14px] whitespace-nowrap",
            tab === t.key ? "border-pos font-semibold text-fg" : "border-transparent text-muted hover:text-fg",
          )}
        >
          {t.label} {t.count != null && <span className="font-mono text-[13px] text-faint">{fmtInt(t.count)}</span>}
          {t.key === "closed" && pl && pl.cost > 0 && (
            <span className={cx("ml-1.5 font-mono text-[13px] tabular-nums", signColor(pl.pl))}>{fmtMillion(pl.pl, true)}</span>
          )}
        </button>
      ))}
    </div>
  );
}

export function PortfolioView({ data, closed }: { data: Portfolio; closed: ClosedHoldings | null }) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [tab, setTab] = useState<Tab>("holding");
  const [closing, setClosing] = useState<{ row: HoldingOk; side: CloseSide } | null>(null);
  const [buying, setBuying] = useState<HoldingOk | null>(null);
  const refresh = () => startTransition(() => router.refresh());
  const [dialog, setDialog] = useState<{ value: DialogValue | null } | null>(null);
  const [alertOpen, setAlertOpen] = useState(false);
  const [syncOpen, setSyncOpen] = useState(false); // đồng bộ từ DNSE (#19)
  const [ruleDialog, setRuleDialog] = useState<{ symbol: string; rule: RuleItem | null } | null>(null);
  const [attachFor, setAttachFor] = useState<HoldingRow | null>(null);
  const [pickedRaw, setPicked] = useState<string | null>(null);
  // Mặc định: mã đầu tiên trong danh mục. Mã đang chọn bị xóa thì quay về mã đầu tiên
  const pickedRow = data.rows.find((r) => r.symbol === pickedRaw) ?? data.rows[0];
  const s = data.summary;

  const addButton = (label: string, className?: string) => (
    <Button onClick={() => setDialog({ value: null })} className={cx(BAR_BUTTON, className)}>
      <PlusIcon />
      {label}
    </Button>
  );
  // Đồng bộ DNSE (#19) chỉ khi hạng có tính năng `broker` (hiện chỉ admin)
  const syncButton = (className?: string) => data.broker && (
    <Button variant="ghost" onClick={() => setSyncOpen(true)} title="Đồng bộ mã đang giữ từ tài khoản DNSE" className={cx(BAR_BUTTON, className)}>
      {/* Hai mũi tên vòng: đồng bộ */}
      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M20 11a8 8 0 0 0-14.3-4.9L4 8" />
        <path d="M4 3v5h5" />
        <path d="M4 13a8 8 0 0 0 14.3 4.9L20 16" />
        <path d="M20 21v-5h-5" />
      </svg>
      <span className="max-sm:sr-only">Đồng bộ DNSE</span>
    </Button>
  );
  const syncDialog = syncOpen && <BrokerSyncDialog onClose={() => setSyncOpen(false)} onDone={refresh} />;
  // Xuất CSV (#66) theo thẻ đang xem: Đang giữ -> danh mục, Đã chốt -> lịch sử chốt kèm ghi chú
  const exportButton = (closedOnly = false) =>
    tab === "closed" || closedOnly ? (
      <ExportLink compact href={EXPORT_HREF.closed} title="Tải lịch sử chốt kèm ghi chú, dạng CSV" />
    ) : (
      <ExportLink compact href={EXPORT_HREF.holdings} title="Tải các mã đang giữ (số lượng, giá vốn, lãi/lỗ, giai đoạn), dạng CSV" />
    );
  const edit = (r: HoldingRow) => setDialog({
    value: { symbol: r.symbol, quantity: r.quantity, cost: r.cost, bought_on: r.bought_on, close: isOk(r) ? r.price : null },
  });
  const form = dialog && (
    <HoldingDialog
      key={dialog.value?.symbol ?? "new"}
      initial={dialog.value}
      onClose={() => setDialog(null)}
      onSaved={() => {
        setDialog(null);
        startTransition(() => router.refresh());
      }}
    />
  );

  const ruleForm = ruleDialog && (
    <RuleDialog
      key={ruleDialog.rule?.id ?? `new-${ruleDialog.symbol}`}
      symbols={data.rows.map((r) => r.symbol)}
      symbol={ruleDialog.symbol}
      rule={ruleDialog.rule}
      catalog={data.rule_catalog}
      costOf={(sym) => data.rows.find((r) => r.symbol === sym)?.cost ?? null}
      onClose={() => setRuleDialog(null)}
      onSaved={() => {
        setRuleDialog(null);
        startTransition(() => router.refresh());
      }}
    />
  );
  const attachForm = attachFor && (
    <AttachSetsDialog
      symbol={attachFor.symbol}
      sets={data.rule_sets ?? []}
      selected={(attachFor.exit_groups ?? []).flatMap((g) => (g.set_id == null ? [] : [g.set_id]))}
      onClose={() => setAttachFor(null)}
      onSaved={() => {
        setAttachFor(null);
        startTransition(() => router.refresh());
      }}
    />
  );
  const addRule = (symbol: string) => setRuleDialog({ symbol, rule: null });
  const editRule = (rule: RuleItem) => setRuleDialog({ symbol: rule.symbol, rule });

  const tabs = <Tabs tab={tab} onTab={setTab} holding={data.rows.length} closed={closed} />;
  const history = <section role="tabpanel" aria-label="Đã chốt"><ClosedHistory data={closed} onChanged={refresh} /></section>;

  if (data.rows.length === 0 && closed?.rows.length) {
    // Đã chốt hết các mã: vẫn xem được lịch sử chốt
    return (
      <>
        <SetStatus kind="ok" text="Chưa có mã đang giữ" />
        <PageBar showStatus={false}>
          <div className="flex gap-2 max-sm:w-full sm:ml-auto">
            {tab === "closed" && exportButton(true)}
            {syncButton("flex-none max-sm:w-11 max-sm:px-0")}
            {addButton("Thêm mã", "max-sm:flex-1")}
          </div>
        </PageBar>
        {tabs}
        {tab === "closed" ? history : <p className="m-0 py-6 text-center text-muted">Không còn mã nào đang giữ.</p>}
        {form}
        {syncDialog}
      </>
    );
  }

  if (data.rows.length === 0) {
    return (
      <>
        <SetStatus kind="ok" text="Chưa có mã" />
        <PageBar showStatus={false} />
        <Card className="items-center gap-3 py-16 text-center">
          <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="text-faint">
            <rect x="3" y="8" width="18" height="12" rx="2" />
            <path d="M9 8V6a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2" />
          </svg>
          <h2 className="m-0 text-lg font-semibold">Chưa có mã nào trong danh mục</h2>
          <p className="m-0 max-w-[460px] text-fg-2">Thêm mã, số lượng, giá vốn và ngày mua để theo dõi lãi/lỗ, giai đoạn, pha và khoảng cách tới các mức giá.</p>
          <div className="mt-1 flex flex-wrap justify-center gap-2">
            {addButton("Thêm mã đầu tiên")}
            {syncButton()}
          </div>
        </Card>
        {form}
        {syncDialog}
      </>
    );
  }

  return (
    <>
      <SetStatus kind="ok" text={data.as_of ? `Dữ liệu đến ${fmtDate(data.as_of)}` : "Không tải được dữ liệu"} />
      <PageBar showStatus>
        <div className="flex gap-2 max-sm:w-full">
          <Link href={ACCOUNT_NOTIFY_HREF} aria-label="Cài đặt thông báo" title="Cài đặt thông báo (trang Tài khoản)" className="grid h-11 w-11 flex-none place-items-center rounded-lg border border-line-strong text-fg transition-colors hover:border-muted">
            {/* Chuông có bánh răng: nơi nhận và nội dung thông báo */}
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M6 9a6 6 0 0 1 12 0c0 6 2.5 8 2.5 8h-17S6 15 6 9Z" />
              <path d="M10 20.5a2.2 2.2 0 0 0 4 0" />
            </svg>
          </Link>
          {/* Màn hẹp: chỉ icon (ô vuông 44px) như Xuất CSV để hàng nút vừa một dòng */}
          <Button variant="ghost" onClick={() => setAlertOpen(true)} title="Gửi thông báo" className={cx(BAR_BUTTON, "flex-none max-sm:w-11 max-sm:px-0")}>
            {/* Máy bay giấy: gửi qua Telegram */}
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="text-pos">
              <path d="M21.5 3.5 10.5 13.5" />
              <path d="M21.5 3.5 14.5 21l-4-7.5-7.5-4Z" />
            </svg>
            <span className="max-sm:sr-only">Gửi thông báo</span>
          </Button>
          {exportButton()}
          {syncButton("flex-none max-sm:w-11 max-sm:px-0")}
          {addButton("Thêm mã", "max-sm:flex-1")}
        </div>
      </PageBar>
      <Banner notices={data.notices} warnings={data.warnings} />
      {tabs}
      {tab === "closed" ? (
        history
      ) : (
      <main role="tabpanel" aria-label="Đang giữ" className="flex flex-col gap-4 sm:gap-5">
        <section aria-label="Tổng quan danh mục" className="grid grid-cols-2 gap-3 sm:gap-5 wide:grid-cols-5">
          <SummaryTile title="Giá trị hiện tại" value={fmtMillion(s.value)} note={`${s.count} mã`} />
          <SummaryTile title="Tổng vốn" value={fmtMillion(s.cost)} note="theo giá vốn đã nhập" />
          <SummaryTile title="Lãi/lỗ tạm tính" value={fmtMillion(s.pl, true)} note={fmtPct2(s.pl_pct)} color={signColor(s.pl)} noteMono />
          <SummaryTile title="Thay đổi trong phiên" value={fmtMillion(s.day, true)} note={fmtPct2(s.day_pct)} color={signColor(s.day)} noteMono />
          <SummaryTile
            title="Mã đủ điều kiện chốt"
            value={s.symbols_with_rules ? `${s.symbols_profit + s.symbols_loss}/${s.symbols_with_rules}` : "—"}
            note={s.symbols_with_rules ? `chốt lãi ${s.symbols_profit} · chốt lỗ ${s.symbols_loss} · gần đạt ${s.symbols_near}` : "chưa đặt quy tắc nào"}
            color={s.symbols_loss ? "text-neg" : s.symbols_profit ? "text-pos" : s.symbols_near ? "text-event" : undefined}
          />
        </section>
        <section aria-labelledby="holdings-h" className="flex flex-col gap-3 overflow-hidden sm:gap-0 sm:rounded-xl sm:border sm:border-line sm:bg-surface">
          <h2 id="holdings-h" className="m-0 text-sm font-semibold sm:px-5 sm:pt-4 sm:pb-3">Các mã đang giữ</h2>
          <HoldingsTable rows={data.rows} picked={pickedRow.symbol} onPick={setPicked} onEdit={edit} onCloseHolding={(row, side) => setClosing({ row, side })} onBuy={setBuying} />
          <HoldingCards rows={data.rows} picked={pickedRow.symbol} onPick={setPicked} onEdit={edit} onAddRule={addRule} onEditRule={editRule} onAttach={setAttachFor} onCloseHolding={(row, side) => setClosing({ row, side })} onBuy={setBuying} />
          <p className="m-0 text-xs text-faint sm:px-5 sm:pt-3 sm:pb-3.5">Lãi/lỗ chưa tính phí và thuế. Mức vô hiệu chỉ cho biết cấu trúc không còn hiệu lực, chưa phải tín hiệu bán đã kiểm chứng.</p>
        </section>
        <RulesPanel row={pickedRow} nearPct={data.near_pct} onAdd={() => addRule(pickedRow.symbol)} onEdit={editRule} onAttach={() => setAttachFor(pickedRow)} />
        <BuyLog key={pickedRow.symbol} row={pickedRow} onChanged={refresh} />
      </main>
      )}
      {form}
      {ruleForm}
      {attachForm}
      {closing && (
        <CloseDialog
          key={`${closing.row.symbol}-${closing.side}`}
          row={closing.row}
          side={closing.side}
          onClose={() => setClosing(null)}
          onDone={() => {
            setClosing(null);
            refresh();
          }}
        />
      )}
      {buying && (
        <BuyDialog
          key={buying.symbol}
          row={buying}
          onClose={() => setBuying(null)}
          onDone={() => {
            setBuying(null);
            refresh();
          }}
        />
      )}
      {alertOpen && <AlertDialog onClose={() => setAlertOpen(false)} />}
      {syncDialog}
    </>
  );
}
