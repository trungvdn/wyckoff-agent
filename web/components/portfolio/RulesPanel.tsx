"use client";

// Quy tắc bán của một mã, tách chốt lãi và chốt lỗ: bảng trên máy tính, danh sách gọn trong thẻ trên điện thoại.
// Màu: đạt chốt lãi xanh, đạt chốt lỗ đỏ, gần đạt hổ phách. Luôn kèm chữ, không chỉ dựa vào màu.
import Link from "next/link";
import { cx } from "@/components/ui/Card";
import { RULE_SETS_HREF } from "@/lib/market";
import { fmtDate, fmtDateShort, fmtPct2 } from "@/lib/format";
import { ruleNowText, ruleThresholdText } from "@/lib/today";
import type { HoldingRow, RuleItem } from "@/lib/types";

export type Attention = HoldingRow["attention"];

export function attentionTint(a: Attention): string {
  return a === "loss" ? "bg-neg-soft" : a === "profit" ? "bg-pos-soft" : a === "near" ? "bg-event-soft" : "";
}

const ATTENTION_TEXT = { loss: "Đủ điều kiện chốt lỗ", profit: "Đủ điều kiện chốt lãi", near: "Gần đủ điều kiện chốt" };

function WarnIcon({ className, size = 14 }: { className?: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={cx("flex-none", className)}>
      <path d="M12 4 2.8 20h18.4Z" />
      <line x1="12" y1="10" x2="12" y2="14.5" />
      <line x1="12" y1="17.5" x2="12" y2="17.5" />
    </svg>
  );
}

function ReadyIcon({ className, size = 14 }: { className?: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={cx("flex-none", className)}>
      <path fillRule="evenodd" d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm5 7.4-6.2 7L7 12.7l1.4-1.4 2.3 2.3 4.8-5.5Z" />
    </svg>
  );
}

/** Biểu tượng cạnh mã: dấu tích khi đã đủ điều kiện chốt, tam giác cảnh báo khi chỉ mới gần đạt. */
export function AttentionIcon({ kind }: { kind: Attention }) {
  if (!kind) return null;
  const color = kind === "loss" ? "text-neg" : kind === "profit" ? "text-pos" : "text-event";
  return (
    <span title={ATTENTION_TEXT[kind]} className={cx("inline-flex", color)}>
      {kind === "near" ? <WarnIcon /> : <ReadyIcon />}
      <span className="sr-only">{ATTENTION_TEXT[kind]}</span>
    </span>
  );
}

/** "1/3 đạt"; chưa có quy tắc nào: "Chưa đặt". */
export function ruleCount(r: HoldingRow): { text: string; note: string; color: string } {
  const met = r.rules.filter((x) => x.met);
  if (!r.rules.length) return { text: "Chưa đặt", note: "", color: "text-muted" };
  const parts = [
    r.exit.profit.ready && "đủ điều kiện chốt lãi",
    r.exit.loss.ready && "đủ điều kiện chốt lỗ",
    r.exit.profit.near && "gần chốt lãi",
    r.exit.loss.near && "gần chốt lỗ",
  ].filter(Boolean);
  return { text: `${met.length}/${r.rules.length} đạt`, note: parts.join(", "), color: "text-fg" };
}

/** Nhãn nhỏ trong ô Quy tắc của mã. */
export function RuleBadges({ row }: { row: { exit: Record<"profit" | "loss", { ready: boolean; near: boolean }> } }) {
  const { profit, loss } = row.exit;
  const base = "inline-flex h-5 items-center gap-1 rounded-full px-2 text-xs font-semibold whitespace-nowrap";
  const nearBadge = cx(base, "border border-event text-event");
  return (
    <>
      {profit.ready && <span className={cx(base, "bg-pos text-on-pos")}><ReadyIcon size={12} />Chốt lãi</span>}
      {loss.ready && <span className={cx(base, "bg-neg text-on-neg")}><ReadyIcon size={12} />Chốt lỗ</span>}
      {profit.near && <span className={nearBadge}><WarnIcon size={12} />Gần chốt lãi</span>}
      {loss.near && <span className={nearBadge}><WarnIcon size={12} />Gần chốt lỗ</span>}
    </>
  );
}

const CHIP = "inline-flex h-6 items-center gap-1 rounded-full border px-2.5 text-xs font-semibold whitespace-nowrap";

/**
 * Quy tắc đã đạt chỉ mang màu chốt khi cả nhóm đều đạt; chưa đủ nhóm thì chỉ ghi "Đạt".
 * `short`: luôn ghi "Đạt" (vẫn tô màu chốt khi cả nhóm đạt), cho khung hẹp như form lệnh của Đầu tư giả lập.
 */
export function StatusChip({ rule, groupReady, short = false }: { rule: RuleItem; groupReady: boolean; short?: boolean }) {
  if (rule.error || rule.note) return <span className={cx(CHIP, "border-line-strong text-muted")}>Chưa tính được</span>;
  if (rule.met) {
    const text = rule.fresh && !short ? "Vừa đạt" : "Đạt";
    if (!groupReady) return <span className={cx(CHIP, "border-muted text-fg")}>{text}</span>;
    return (
      <span className={cx(CHIP, rule.side === "profit" ? "border-pos bg-pos text-on-pos" : "border-neg bg-neg text-on-neg")}>
        <ReadyIcon size={13} />{short ? "Đạt" : `${text} ${rule.side === "profit" ? "chốt lãi" : "chốt lỗ"}`}
      </span>
    );
  }
  if (rule.near) return <span className={cx(CHIP, "border-event text-event")}><WarnIcon size={13} />Gần đạt</span>;
  return <span className={cx(CHIP, "border-line-strong text-muted")}>Chưa đạt</span>;
}

/** Nền dòng của một quy tắc. */
function ruleTint(r: RuleItem, groupReady: boolean): string {
  if (r.met) return groupReady ? (r.side === "profit" ? "bg-pos-soft" : "bg-neg-soft") : "";
  return r.near ? "bg-event-soft" : "";
}

function SufficientTag() {
  return <span className="ml-2 inline-flex h-5 items-center rounded border border-line-strong px-1.5 text-xs font-medium whitespace-nowrap text-fg-2">Đạt là đủ</span>;
}

function groupStatus(g: HoldingRow["exit"]["profit"], title: string): { text: string; className: string } {
  if (!g.total) return { text: "chưa có quy tắc", className: "text-muted" };
  const count = `đạt ${g.met}/${g.total}`;
  if (g.ready) {
    const reason = g.by_sufficient && g.met < g.total ? " nhờ quy tắc đạt là đủ" : "";
    return { text: `${count} · ${g.fresh ? "vừa đủ" : "đủ"} điều kiện ${title.toLowerCase()}${reason}`, className: "font-semibold text-fg" };
  }
  if (g.near) return { text: `${count} · gần đủ điều kiện`, className: "font-semibold text-event" };
  const need = g.has_sufficient ? "cần đạt toàn bộ hoặc một quy tắc đạt là đủ" : "cần đạt toàn bộ";
  return { text: `${count} · ${need} để ${title.toLowerCase()}`, className: "text-muted" };
}

const nowText = ruleNowText;
const thresholdText = ruleThresholdText;
/** Cột số dùng chữ đơn sắc; quy tắc giai đoạn và ngưỡng bằng chữ thì không. */
const monoNow = (r: RuleItem) => r.now_type !== "text";

function sinceText(r: RuleItem): string {
  if (!r.since) return "—";
  return r.fresh ? fmtDate(r.since) : `${fmtDate(r.since)} · ${r.sessions} phiên`;
}

function MoreButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" aria-label={label} onClick={onClick} className="inline-grid size-11 flex-none cursor-pointer place-items-center rounded-lg text-muted hover:bg-raised hover:text-fg">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.8" /><circle cx="12" cy="12" r="1.8" /><circle cx="19" cy="12" r="1.8" /></svg>
    </button>
  );
}

const GROUPS = [
  { side: "profit", title: "Chốt lãi", color: "text-pos" },
  { side: "loss", title: "Chốt lỗ", color: "text-neg" },
] as const;

const TH = "border-y border-line px-3 py-2 font-medium";
const TD = "border-b border-line px-3 py-1";

function rulesNote(nearPct: number) {
  return `Quy tắc do bạn đặt. Một nhóm đủ điều kiện chốt khi đạt toàn bộ quy tắc trong nhóm, hoặc khi một quy tắc "Đạt là đủ" đạt; quyết định bán thuộc về bạn. "Gần đạt": giá còn cách ngưỡng không quá ${String(nearPct).replace(".", ",")}%, giai đoạn đang ở mức tiềm năng, còn không quá 3 phiên là đủ số phiên nắm giữ, hoặc đã dưới mức nhưng chưa đủ số phiên nằm dưới. "Đạt từ": phiên đầu của chuỗi đạt liên tục đến nay, tính từ ngày mua. Mỗi bộ quy tắc gắn vào mã là một nhóm riêng: mã đủ điều kiện chốt khi quy tắc riêng hoặc một bộ bất kỳ đủ.`;
}

type Group = HoldingRow["exit_groups"][number];

/** Nhóm quy tắc riêng của mã; dữ liệu cũ chưa có `exit_groups` thì lấy trạng thái gộp. */
function ownGroup(row: HoldingRow): Group {
  return row.exit_groups?.[0] ?? { set_id: null, name: null, ...row.exit };
}

const setGroups = (row: HoldingRow): Group[] => (row.exit_groups ?? []).slice(1);
const itemsOf = (row: HoldingRow, setId: number | null) => row.rules.filter((r) => (r.set_id ?? null) === setId);
const setHref = (setId: number) => `${RULE_SETS_HREF}#bo-${setId}`;

/** Quy tắc trong bộ sửa ở trang Bộ quy tắc, không sửa riêng cho từng mã. */
function EditSetLink({ setId, label }: { setId: number; label: string }) {
  return (
    <Link href={setHref(setId)} aria-label={label} title="Sửa ở trang Bộ quy tắc" className="inline-grid size-11 flex-none place-items-center rounded-lg text-muted hover:bg-raised hover:text-fg">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M14 4h6v6" />
        <path d="M20 4 11 13" />
        <path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
      </svg>
    </Link>
  );
}

function RowAction({ r, onEdit }: { r: RuleItem; onEdit: (r: RuleItem) => void }) {
  if (r.set_id != null) return <EditSetLink setId={r.set_id} label={`Sửa quy tắc ${r.label} trong bộ ${r.set_name}`} />;
  return <MoreButton label={`Sửa hoặc xóa quy tắc ${r.label} của ${r.symbol}`} onClick={() => onEdit(r)} />;
}

/** Bảng quy tắc của một nhóm, tách chốt lãi và chốt lỗ. Bộ quy tắc chỉ hiện phía có quy tắc. */
function RuleTable({ items, group, allSides, onEdit }: { items: RuleItem[]; group: Group; allSides: boolean; onEdit: (r: RuleItem) => void }) {
  return (
    <div className="relative overflow-x-auto">{/* relative: giữ chữ sr-only trong vùng cuộn, không kéo giãn trang */}
      <table className="w-full min-w-[820px] border-collapse text-[13px]">
        <thead>
          <tr className="text-left text-muted">
            <th scope="col" className={cx(TH, "pl-5")}>Quy tắc</th>
            <th scope="col" className={TH}>Trạng thái</th>
            <th scope="col" className={cx(TH, "text-right")}>Hiện tại</th>
            <th scope="col" className={cx(TH, "text-right")}>Ngưỡng</th>
            <th scope="col" className={cx(TH, "text-right")}>Giá còn cách</th>
            <th scope="col" className={TH}>Đạt từ</th>
            <th scope="col" className={cx(TH, "pr-5")}><span className="sr-only">Thao tác</span></th>
          </tr>
        </thead>
        {GROUPS.map((g) => {
          const sideItems = items.filter((r) => r.side === g.side);
          if (!allSides && !sideItems.length) return null;
          const exit = group[g.side];
          const status = groupStatus(exit, g.title);
          return (
            <tbody key={g.side}>
              <tr>
                <th scope="colgroup" colSpan={7} className={cx("border-b border-line bg-sunken px-5 py-1.5 text-left text-xs font-semibold tracking-[0.04em] uppercase", g.color)}>
                  {g.title}
                  <span className={cx("ml-2 font-normal tracking-normal normal-case", status.className)}>{status.text}</span>
                </th>
              </tr>
              {sideItems.map((r) => (
                <tr key={r.key} className={ruleTint(r, exit.ready)}>
                  <th scope="row" className={cx(TD, "pl-5 text-left font-normal")}>
                    {r.label}
                    {r.sufficient && <SufficientTag />}
                    {r.note && <div className="text-xs text-faint">{r.note}</div>}
                    {!r.note && r.detail && <div className="text-xs text-muted">{r.detail}</div>}
                  </th>
                  <td className={TD}><StatusChip rule={r} groupReady={exit.ready} /></td>
                  <td className={cx(TD, "text-right whitespace-nowrap", monoNow(r) && "font-mono tabular-nums")}>{nowText(r)}</td>
                  <td className={cx(TD, "text-right", r.threshold_text ? "text-xs" : "font-mono whitespace-nowrap tabular-nums")}>{thresholdText(r)}</td>
                  <td className={cx(TD, "text-right font-mono tabular-nums", r.near ? "font-semibold text-event" : "text-muted")}>{r.gap_pct !== null ? fmtPct2(r.gap_pct) : "—"}</td>
                  <td className={cx(TD, "text-muted")}>{sinceText(r)}</td>
                  <td className="border-b border-line py-0 pr-5 pl-1 text-right"><RowAction r={r} onEdit={onEdit} /></td>
                </tr>
              ))}
            </tbody>
          );
        })}
      </table>
    </div>
  );
}

const BUTTON = "h-11 cursor-pointer rounded-lg border border-line-strong px-3.5 font-semibold transition-colors hover:border-muted";

/** Tên bộ và trạng thái gọn của cả bộ. */
function SetHeading({ group, compact }: { group: Group; compact?: boolean }) {
  const ready = group.loss.ready ? "đủ điều kiện chốt lỗ" : group.profit.ready ? "đủ điều kiện chốt lãi" : group.loss.near || group.profit.near ? "gần đủ" : null;
  const total = group.profit.total + group.loss.total;
  const met = group.profit.met + group.loss.met;
  return (
    <div className={cx("flex flex-wrap items-baseline gap-x-2.5 gap-y-1", compact ? "mt-2" : "border-t border-line px-5 pt-3.5 pb-2")}>
      <h3 className="m-0 text-sm font-semibold">Bộ: {group.name}</h3>
      <span className="text-[13px] text-muted">{total ? `đạt ${met}/${total}` : "bộ chưa có quy tắc nào"}</span>
      {ready && <span className={cx("text-[13px] font-semibold", group.loss.ready ? "text-neg" : group.profit.ready ? "text-pos" : "text-event")}>{ready}</span>}
      <Link href={setHref(group.set_id!)} className="text-[13px] text-muted underline-offset-2 hover:text-fg hover:underline">Sửa bộ</Link>
    </div>
  );
}

/** Khối dưới bảng trên máy tính. */
export function RulesPanel({ row, nearPct, onAdd, onEdit, onAttach }: {
  row: HoldingRow;
  nearPct: number;
  onAdd: () => void;
  onEdit: (r: RuleItem) => void;
  onAttach: () => void;
}) {
  const met = row.rules.filter((x) => x.met).length;
  const own = itemsOf(row, null);
  const sets = setGroups(row);
  return (
    <section aria-labelledby="rules-h" className="overflow-hidden rounded-xl border border-line bg-surface max-sm:hidden">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-5 py-3">
        <div className="flex flex-wrap items-baseline gap-x-2.5">
          <h2 id="rules-h" className="m-0 text-sm font-semibold">Quy tắc bán của <span className="font-mono">{row.symbol}</span></h2>
          {row.rules.length > 0 && <span className="text-[13px] text-muted">đạt {met}/{row.rules.length}</span>}
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={onAttach} className={BUTTON}>Gắn bộ quy tắc{sets.length ? ` (${sets.length})` : ""}</button>
          <button type="button" onClick={onAdd} className={BUTTON}>Thêm quy tắc cho {row.symbol}</button>
        </div>
      </div>
      {own.length === 0 && sets.length === 0 ? (
        <p className="m-0 border-t border-line px-5 py-7 text-center text-fg-2">Chưa đặt quy tắc nào cho {row.symbol}.</p>
      ) : (
        <>
          {sets.length > 0 && <h3 className="m-0 border-t border-line px-5 pt-3.5 pb-2 text-sm font-semibold">Quy tắc riêng{own.length ? "" : <span className="ml-2.5 font-normal text-muted">chưa có</span>}</h3>}
          {own.length > 0 && <RuleTable items={own} group={ownGroup(row)} allSides onEdit={onEdit} />}
          {sets.map((g) => (
            <div key={g.set_id}>
              <SetHeading group={g} />
              {itemsOf(row, g.set_id).length > 0 && <RuleTable items={itemsOf(row, g.set_id)} group={g} allSides={false} onEdit={onEdit} />}
            </div>
          ))}
        </>
      )}
      <p className="m-0 px-5 pt-3 pb-3.5 text-xs text-faint">{rulesNote(nearPct)}</p>
    </section>
  );
}

function shortDetail(r: RuleItem): string {
  if (r.note) return r.note;
  if (r.now_type === "text") return r.met ? `từ ${fmtDateShort(r.since)}` : `đang ${r.now}`;
  const since = r.met && !r.fresh ? ` · từ ${fmtDateShort(r.since)}` : "";
  if (r.threshold == null || r.now_type === "sessions" || r.now_type === "ratio" || r.gap_pct == null) {
    return `${r.detail ?? `${nowText(r)} · ngưỡng ${thresholdText(r)}`}${since}`;
  }
  if (r.met) return `${nowText(r)} · ngưỡng ${thresholdText(r)}${since}`;
  return `ngưỡng ${thresholdText(r)} · ${fmtPct2(r.gap_pct)}`;
}

function InlineGroup({ items, group, onEdit }: { items: RuleItem[]; group: Group; onEdit: (r: RuleItem) => void }) {
  return (
    <>
      {GROUPS.map((g) => {
        const sideItems = items.filter((r) => r.side === g.side);
        if (!sideItems.length) return null;
        const exit = group[g.side];
        const status = groupStatus(exit, g.title);
        return (
          <div key={g.side} className="flex flex-col">
            <div className={cx("mt-1.5 text-xs font-semibold tracking-[0.04em] uppercase", g.color)}>
              {g.title}
              <span className={cx("ml-2 font-normal tracking-normal normal-case", status.className)}>{status.text}</span>
            </div>
            {sideItems.map((r) => (
              <div key={r.key} className="grid grid-cols-[1fr_44px] items-center gap-1 border-t border-line pt-2 pb-1 first:mt-1">
                <div className="flex min-w-0 flex-col gap-0.5">
                  <div>{r.label}{r.sufficient && <SufficientTag />}</div>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-muted">
                    <StatusChip rule={r} groupReady={exit.ready} />
                    <span className={cx("font-mono tabular-nums", r.near && "text-event")}>{shortDetail(r)}</span>
                  </div>
                </div>
                <RowAction r={r} onEdit={onEdit} />
              </div>
            ))}
          </div>
        );
      })}
    </>
  );
}

/** Danh sách mở ngay trong thẻ của mã trên điện thoại. */
export function RulesInline({ row, onAdd, onEdit, onAttach }: { row: HoldingRow; onAdd: () => void; onEdit: (r: RuleItem) => void; onAttach: () => void }) {
  const own = itemsOf(row, null);
  const sets = setGroups(row);
  return (
    <div className="flex flex-col pr-2">
      {own.length === 0 && sets.length === 0 && <p className="m-0 pt-1 text-fg-2">Chưa đặt quy tắc nào cho {row.symbol}.</p>}
      {sets.length > 0 && own.length > 0 && <div className="mt-1.5 text-[13px] font-semibold">Quy tắc riêng</div>}
      <InlineGroup items={own} group={ownGroup(row)} onEdit={onEdit} />
      {sets.map((g) => (
        <div key={g.set_id} className="flex flex-col">
          <SetHeading group={g} compact />
          <InlineGroup items={itemsOf(row, g.set_id)} group={g} onEdit={onEdit} />
        </div>
      ))}
      <div className="mt-2 grid grid-cols-2 gap-2">
        <button type="button" onClick={onAttach} className="h-11 cursor-pointer rounded-lg border border-line-strong font-semibold">Gắn bộ quy tắc</button>
        <button type="button" onClick={onAdd} className="h-11 cursor-pointer rounded-lg border border-line-strong font-semibold">Thêm quy tắc</button>
      </div>
    </div>
  );
}
