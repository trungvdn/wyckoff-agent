"use client";

// Trang Giả lập mua bán (#60): vị thế giả định, hiệu suất đầu tư (tổng giá vốn, lợi nhuận). Hệ thống không tự bán:
// quy tắc đạt thì hiện nhãn Chốt lãi / Chốt lỗ như trang Nắm giữ, người dùng tự chốt; lệnh chốt so với giữ tiếp và với bán
// ngay khi quy tắc đạt. Mọi con số lấy từ API; giao diện chỉ định dạng. Chỉ mô tả, không phải khuyến nghị mua bán.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore, useTransition, type FormEvent } from "react";
import { Banner } from "@/components/dashboard/Banner";
import { SetStatus } from "@/components/layout/StatusContext";
import { Button } from "@/components/ui/Button";
import { Card, cx } from "@/components/ui/Card";
import { UnderlineTabs } from "@/components/ui/UnderlineTabs";
import { DownloadIcon, PlusIcon } from "@/components/ui/Icons";
import { parseCost } from "@/components/portfolio/HoldingDialog";
import { RuleBadges } from "@/components/portfolio/RulesPanel";
import { ApiError, EXPORT_HREF, deleteForwardPosition, sellForwardPosition, setForwardNote, undoForwardSale } from "@/lib/api";
import { fmtDate, fmtInt, fmtMillion, fmtPct2, fmtPrice } from "@/lib/format";
import { RULE_SETS_HREF, symbolHref } from "@/lib/market";
import type { ForwardGroupTotal, ForwardMark, ForwardRow, ForwardSummary, ForwardTest } from "@/lib/types";
import { DisciplineCard } from "./DisciplineCard";
import { ForwardDialog } from "./ForwardDialog";

export const signColor = (x: number | null | undefined) => (x == null || x === 0 ? "text-muted" : x < 0 ? "text-neg" : "text-pos");
const STATUS: Record<ForwardRow["status"], string> = {
  holding: "Đang giữ",
  sold: "Đã chốt",
  waiting: "Chưa có phiên từ ngày mua",
  error: "Không tải được dữ liệu",
};

function Stat({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <span className="text-[13px] text-muted">{label}</span>
      <span className={cx("font-mono text-lg font-semibold tabular-nums", tone)}>{value}</span>
      {sub && <span className="text-xs text-faint">{sub}</span>}
    </div>
  );
}

function Summary({ s, costPct }: { s: ForwardSummary; costPct: number }) {
  return (
    <Card labelledBy="ft-sum">
      <h2 id="ft-sum" className="m-0 text-sm font-semibold">Hiệu suất đầu tư giả định</h2>
      <div className="grid grid-cols-2 gap-x-6 gap-y-4 lg:grid-cols-4">
        <Stat
          label="Tổng giá vốn"
          value={fmtMillion(s.cost)}
          sub={`${fmtInt(s.holding)} đang giữ · ${fmtInt(s.sold)} đã chốt`}
        />
        <Stat label="Giá trị hiện tại" value={fmtMillion(s.value)} sub="Đã chốt: theo giá chốt, sau chi phí" />
        <Stat label="Lợi nhuận" value={fmtMillion(s.pl, true)} sub={fmtPct2(s.pl_pct)} tone={signColor(s.pl)} />
        <Stat
          label="Nếu giữ tiếp các mã đã chốt"
          value={s.sold ? fmtMillion(s.hold_all_pl, true) : "—"}
          sub={s.sold ? `Lệnh chốt ${s.sold_vs_hold >= 0 ? "hơn" : "kém"} ${fmtMillion(Math.abs(s.sold_vs_hold))}` : "Chưa có lệnh chốt"}
          tone={s.sold ? signColor(s.hold_all_pl) : undefined}
        />
      </div>
      {(s.profit_ready > 0 || s.loss_ready > 0) && (
        <p className="m-0 text-[13px] text-fg-2">
          Đang đạt tiêu chí: {s.profit_ready > 0 && <span className="font-semibold text-pos">{fmtInt(s.profit_ready)} Chốt lãi</span>}
          {s.profit_ready > 0 && s.loss_ready > 0 && " · "}
          {s.loss_ready > 0 && <span className="font-semibold text-neg">{fmtInt(s.loss_ready)} Chốt lỗ</span>}. Bạn tự quyết chốt hay giữ.
        </p>
      )}
      <SoldComparison s={s} />
      <p className="m-0 text-xs text-faint">
        Cả hai nhánh đều trừ chi phí khứ hồi {fmtPct2(costPct).replace("+", "")}. Số lệnh còn ít nên chỉ để tham khảo; đây là mô tả kết quả, không phải khuyến nghị mua bán.
      </p>
    </Card>
  );
}

/** Lệnh chốt so với giữ tiếp (bảng theo mốc) và với bán ngay khi quy tắc đạt, trung bình các lệnh đã chốt. */
export function SoldComparison({ s }: { s: ForwardSummary }) {
  const sold = s.marks.filter((m) => m.n > 0);
  return (
    <>
      {sold.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] border-collapse text-[13px]">
            <caption className="pb-2 text-left text-muted">Lệnh chốt so với giữ tiếp, trung bình các lệnh đã chốt (điểm %, dương: chốt có lợi hơn)</caption>
            <thead>
              <tr className="text-left text-muted">
                <th scope="col" className="border-y border-line px-2 py-1.5 font-medium">Mốc</th>
                <th scope="col" className="border-y border-line px-2 py-1.5 text-right font-medium">Số lệnh</th>
                <th scope="col" className="border-y border-line px-2 py-1.5 text-right font-medium">Chốt hơn</th>
                <th scope="col" className="border-y border-line px-2 py-1.5 text-right font-medium">Chốt kém</th>
                <th scope="col" className="border-y border-line px-2 py-1.5 text-right font-medium">Chênh lệch trung bình</th>
              </tr>
            </thead>
            <tbody>
              {sold.map((m) => (
                <tr key={m.label}>
                  <th scope="row" className="border-b border-line px-2 py-2 text-left font-normal">{m.label}</th>
                  <td className="border-b border-line px-2 py-2 text-right font-mono tabular-nums">{fmtInt(m.n)}</td>
                  <td className="border-b border-line px-2 py-2 text-right font-mono tabular-nums">{fmtInt(m.better)}</td>
                  <td className="border-b border-line px-2 py-2 text-right font-mono tabular-nums">{fmtInt(m.worse)}</td>
                  <td className={cx("border-b border-line px-2 py-2 text-right font-mono tabular-nums", signColor(m.mean_diff_pct))}>{fmtPct2(m.mean_diff_pct)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {s.vs_rule.n > 0 && (
        <p className="m-0 text-[13px] text-fg-2">
          So với bán ngay khi quy tắc đạt (mở cửa phiên sau): {fmtInt(s.vs_rule.better)} lệnh chốt hơn, {fmtInt(s.vs_rule.worse)} kém trên{" "}
          {fmtInt(s.vs_rule.n)} lệnh, chênh lệch trung bình{" "}
          <span className={cx("font-mono font-semibold", signColor(s.vs_rule.mean_diff_pct))}>{fmtPct2(s.vs_rule.mean_diff_pct)}</span>.
        </p>
      )}
    </>
  );
}

export function MarkCell({ m }: { m: ForwardMark }) {
  return (
    <div className="flex min-w-0 flex-col text-[13px]" title={m.date ? `Đóng cửa ${fmtDate(m.date)}: ${fmtPrice(m.close)}` : undefined}>
      <span className="text-muted">{m.label}</span>
      {m.diff_pct == null ? (
        <span className="text-faint">Chưa đủ phiên</span>
      ) : (
        <>
          <span className="text-xs text-muted">
            Nếu giữ tiếp: <span className={cx("font-mono font-semibold tabular-nums", signColor(m.hold_ret_pct))}>{fmtPct2(m.hold_ret_pct)}</span>
          </span>
          <span className="text-xs text-muted">
            Chênh lệch: <span className={cx("font-mono font-semibold tabular-nums", signColor(m.diff_pct))}>{fmtPct2(m.diff_pct)}</span>{" "}
            <span className="font-mono text-faint tabular-nums">({fmtMillion(m.diff_value, true)})</span>
          </span>
        </>
      )}
    </div>
  );
}

export function RuleChips({ row }: { row: ForwardRow }) {
  return (
    <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
      {row.rules.map((r) => (
        <li
          key={r.id}
          className={cx(
            "rounded-full border px-2.5 py-0.5 text-xs",
            r.met ? "border-event text-event" : r.near ? "border-line-strong text-fg" : "border-line text-muted",
          )}
        >
          {r.side === "profit" ? "Chốt lãi" : "Chốt lỗ"}: {r.label}
          {r.met ? " · đã đạt" : r.near ? " · gần đạt" : ""}
        </li>
      ))}
    </ul>
  );
}

export const SIDE_TEXT = { profit: "Chốt lãi", loss: "Chốt lỗ" } as const;
/** Ghi chú lý do chốt tối đa bấy nhiêu ký tự, khớp `NOTE_MAX_CHARS` ở wyckoff/portfolio.py (#66) */
export const NOTE_MAX = 500;

/** Ô ghi chú lý do chốt (#66): dữ liệu riêng, không gửi AI, không vào tin cảnh báo. */
function NoteField({ value, onChange, autoFocus }: { value: string; onChange: (v: string) => void; autoFocus?: boolean }) {
  const over = value.length > NOTE_MAX;
  return (
    <label className="flex flex-col gap-1.5 text-[13px] text-muted">
      <span className="flex justify-between gap-2">
        Ghi chú lý do chốt (không bắt buộc)
        <span className={cx("font-mono text-xs", over ? "text-neg" : "text-faint")}>{fmtInt(value.length)}/{fmtInt(NOTE_MAX)}</span>
      </span>
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        rows={2}
        autoFocus={autoFocus}
        aria-invalid={over}
        placeholder="Ví dụ: thủng hỗ trợ của range, đủ mục tiêu P&F"
        className={cx(
          "min-h-16 w-full resize-y rounded-lg border border-line-strong bg-surface px-3 py-2 text-[14px] text-fg outline-none placeholder:text-faint focus:border-pos",
          over && "border-neg!",
        )}
      />
    </label>
  );
}

/** Ghi chú của lệnh chốt đã ghi (#66): hiện, sửa hoặc xóa mà không phải bỏ lệnh chốt. */
export function SaleNote({ note, save, onSaved }: { note: string | null; save: (note: string | null) => Promise<unknown>; onSaved: () => void }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(note ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (text.length > NOTE_MAX) return setError(`Ghi chú tối đa ${fmtInt(NOTE_MAX)} ký tự.`);
    setSaving(true);
    setError(null);
    try {
      await save(text.trim() || null);
      setEditing(false);
      onSaved();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Không lưu được ghi chú. Thử lại sau.");
    } finally {
      setSaving(false);
    }
  }

  if (editing) {
    return (
      <form onSubmit={submit} noValidate className="flex flex-col gap-2">
        <NoteField value={text} onChange={setText} autoFocus />
        {error && <p role="alert" className="m-0 text-neg">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" disabled={saving} onClick={() => { setEditing(false); setText(note ?? ""); setError(null); }}>Hủy</Button>
          <Button type="submit" disabled={saving}>{saving ? "Đang lưu…" : "Lưu ghi chú"}</Button>
        </div>
      </form>
    );
  }
  return (
    <div className="flex items-start gap-2 text-[13px]">
      {note ? (
        <p className="m-0 min-w-0 flex-1 whitespace-pre-line break-words text-fg-2"><span className="text-muted">Ghi chú: </span>{note}</p>
      ) : (
        <p className="m-0 flex-1 text-faint">Chưa có ghi chú lý do chốt.</p>
      )}
      <Button variant="ghost" onClick={() => { setText(note ?? ""); setEditing(true); }} className="h-8 flex-none px-2.5 text-[13px]">
        {note ? "Sửa ghi chú" : "Thêm ghi chú"}
      </Button>
    </div>
  );
}

/** Hàng nút trên tiêu đề trang: icon đứng trước chữ như `Button`, cùng chiều cao 44px */
export const BAR_BUTTON = "inline-flex items-center justify-center gap-2";

/** Nút tải CSV (#66), cùng kiểu nút viền (`Button variant="ghost"`) với các nút khác trên hàng. Link thường: trình duyệt tải
 * qua rewrite `/api/*` kèm cookie phiên. `compact`: màn hẹp chỉ hiện icon (ô vuông 44px), chữ vẫn có cho trình đọc màn hình. */
export function ExportLink({ href, title, compact, size = "md", className }: {
  href: string; title?: string; compact?: boolean;
  /** `sm`: cùng cỡ với nút lọc 36px cạnh bên (h-9, chữ 13px), như hàng Tất cả / Chờ khớp / Đã đóng của Sổ lệnh giả lập */
  size?: "md" | "sm";
  className?: string;
}) {
  const sm = size === "sm";
  return (
    <a
      href={href}
      download
      title={title}
      className={cx(
        BAR_BUTTON,
        "flex-none border border-line-strong bg-transparent whitespace-nowrap no-underline transition-colors duration-150 hover:border-muted",
        sm ? "h-9 gap-1.5 rounded-md px-3 text-[13px] text-fg-2" : "h-11 rounded-lg px-[18px] text-sm font-semibold text-fg",
        compact && (sm ? "max-sm:w-9 max-sm:px-0" : "max-sm:w-11 max-sm:px-0"),
        className,
      )}
    >
      <DownloadIcon className={cx("text-fg-2", sm && "size-[15px]")} />
      <span className={cx(compact && "max-sm:sr-only")}>Xuất CSV</span>
    </a>
  );
}
export const SELL_FIELD = "h-11 w-full rounded-lg border border-line-strong bg-surface px-3 font-mono text-[15px] text-fg outline-none focus:border-pos";

/** Chốt lãi hoặc chốt lỗ bằng tay: ngày bán (mặc định phiên mới nhất) và giá bán (mặc định giá đóng cửa). Dùng cho vị thế
 * giả định và cho Nắm giữ (#61); `submit` gửi lệnh lên API. */
export function ManualSell({ title, buyDate, asOf, close, side, submit, onCancel, onDone, children }: {
  title: string;
  /** Ô nhập thêm đặt dưới tiêu đề, ví dụ số lượng bán của Nắm giữ (#63) */
  children?: React.ReactNode;
  buyDate: string;
  asOf: string | null;
  close: number | null;
  side: "profit" | "loss";
  submit: (sellDate: string | null, sellPrice: number | null, note: string | null) => Promise<unknown>;
  onCancel: () => void;
  onDone: () => void;
}) {
  const [day, setDay] = useState(asOf ?? "");
  const [price, setPrice] = useState(close != null ? fmtPrice(close) : "");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(e: FormEvent) {
    e.preventDefault();
    const p = price.trim() ? parseCost(price) : null;
    if (price.trim() && p === null) return setError("Giá bán phải lớn hơn 0, tính bằng nghìn đồng.");
    if (note.length > NOTE_MAX) return setError(`Ghi chú tối đa ${fmtInt(NOTE_MAX)} ký tự.`);
    setSaving(true);
    setError(null);
    try {
      await submit(day || null, p, note.trim() || null);
      onDone();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Không lưu được. Thử lại sau.");
      setSaving(false);
    }
  }

  return (
    <form onSubmit={save} noValidate className="flex flex-col gap-2.5 rounded-lg border border-line-strong bg-sunken p-3">
      <p className="m-0 text-[13px] font-semibold">{title}</p>
      {children}
      <div className="grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1.5 text-[13px] text-muted">
          Ngày bán
          <input type="date" value={day} min={buyDate} max={asOf ?? undefined} onChange={(e) => setDay(e.target.value)} className={cx(SELL_FIELD, "[color-scheme:dark]")} />
        </label>
        <label className="flex flex-col gap-1.5 text-[13px] text-muted">
          Giá bán (nghìn đồng)
          <input value={price} onChange={(e) => setPrice(e.target.value)} inputMode="decimal" autoComplete="off" placeholder="Giá đóng cửa" className={SELL_FIELD} />
        </label>
      </div>
      <p className="m-0 text-xs text-faint">Bỏ trống giá thì lấy giá đóng cửa của ngày bán; ngày nghỉ lấy phiên kế tiếp. Lợi suất trừ chi phí khứ hồi như bán theo quy tắc.</p>
      <NoteField value={note} onChange={setNote} />
      {error && <p role="alert" className="m-0 text-neg">{error}</p>}
      <div className="flex justify-end gap-2">
        <Button variant="ghost" disabled={saving} onClick={onCancel}>Hủy</Button>
        <Button type="submit" disabled={saving}>{saving ? "Đang lưu…" : `Lưu lệnh ${SIDE_TEXT[side].toLowerCase()}`}</Button>
      </div>
    </form>
  );
}

type Group = "holding" | "sold";

const GROUPS: { key: Group; label: string; empty: string }[] = [
  { key: "holding", label: "Đang giữ", empty: "Không có vị thế nào đang giữ." },
  { key: "sold", label: "Đã chốt", empty: "Chưa có lệnh chốt lãi, chốt lỗ nào." },
];

/** Tổng của thẻ đang mở: giá vốn, lợi nhuận, và với thẻ đã bán thì hơn hay kém giữ tiếp. */
export function GroupTotal({ t, sold }: { t: ForwardGroupTotal; sold: boolean }) {
  return (
    <div className="flex flex-wrap gap-x-6 gap-y-1 rounded-lg bg-sunken px-4 py-2.5 text-[13px] text-muted">
      <span>
        Giá vốn <span className="font-mono text-fg tabular-nums">{fmtMillion(t.cost)}</span>
      </span>
      <span>
        {sold ? "Lợi nhuận sau chi phí" : "Lãi lỗ tạm tính"}{" "}
        <span className={cx("font-mono font-semibold tabular-nums", signColor(t.pl))}>{fmtMillion(t.pl, true)}</span>{" "}
        <span className={cx("font-mono tabular-nums", signColor(t.pl_pct))}>({fmtPct2(t.pl_pct)})</span>
      </span>
      {sold && t.vs_hold != null && (
        <span>
          So với giữ tiếp tới nay{" "}
          <span className={cx("font-mono font-semibold tabular-nums", signColor(t.vs_hold))}>{fmtMillion(t.vs_hold, true)}</span>
        </span>
      )}
    </div>
  );
}

export type Sort = "added" | "pl_desc" | "pl_asc" | "pct_desc" | "pct_asc";

export const SORTS: { key: Sort; label: string }[] = [
  { key: "added", label: "Mới thêm trước" },
  { key: "pl_desc", label: "Lợi nhuận cao nhất (đồng)" },
  { key: "pl_asc", label: "Lợi nhuận thấp nhất (đồng)" },
  { key: "pct_desc", label: "Lợi nhuận cao nhất (%)" },
  { key: "pct_asc", label: "Lợi nhuận thấp nhất (%)" },
];

// Sắp xếp và ô lọc mã nhớ ở trình duyệt này (tiện ích riêng mỗi người xem, không lưu server). Trình duyệt chặn
// localStorage thì vẫn đổi được trong lúc mở trang, chỉ không nhớ khi tải lại.
export function browserPref<T extends string>(key: string, fallback: T, valid: (v: string) => boolean) {
  const listeners = new Set<() => void>();
  let inMemory: T | null = null;
  const read = (): T => {
    if (inMemory !== null) return inMemory;
    try {
      const v = window.localStorage.getItem(key);
      return v !== null && valid(v) ? (v as T) : fallback;
    } catch {
      return fallback;
    }
  };
  const write = (v: T) => {
    inMemory = v;
    try {
      if (v === fallback) window.localStorage.removeItem(key);
      else window.localStorage.setItem(key, v);
    } catch {
      // trình duyệt chặn lưu: giữ trong bộ nhớ
    }
    listeners.forEach((f) => f());
  };
  const subscribe = (f: () => void) => {
    listeners.add(f);
    return () => {
      listeners.delete(f);
    };
  };
  return { read, write, subscribe, server: () => fallback };
}

const sortPref = browserPref<Sort>("wyckoff.forward-test.sort", "added", (v) => SORTS.some((o) => o.key === v));
const queryPref = browserPref<string>("wyckoff.forward-test.symbol", "", (v) => /^[A-Z0-9]{0,10}$/.test(v));
const rulePref = browserPref<string>("wyckoff.forward-test.rule", "", (v) => v.length <= 200);

/** Quy tắc để lọc: mọi quy tắc gắn với vị thế. */
export function rulesOf(r: ForwardRow): string[] {
  return r.rules.map((x) => x.label);
}

/** Sắp xếp theo số API trả về; vị thế chưa có lãi lỗ (lỗi dữ liệu) luôn ở cuối. */
export function sortRows(rows: ForwardRow[], sort: Sort): ForwardRow[] {
  if (sort === "added") return rows;
  const pick = (r: ForwardRow) => (sort.startsWith("pl") ? r.pl : r.pl_pct);
  const dir = sort.endsWith("desc") ? -1 : 1;
  return [...rows].sort((a, b) => {
    const [x, y] = [pick(a), pick(b)];
    if (x == null || y == null) return x == null ? (y == null ? 0 : 1) : -1;
    return (x - y) * dir;
  });
}

/** Nhóm của vị thế: đã chốt thủ công, còn lại (đang giữ, chưa có phiên, lỗi dữ liệu) là đang giữ. */
function groupOf(r: ForwardRow): Group {
  return r.sale ? "sold" : "holding";
}

/** Lần đầu quy tắc đạt và lệnh bán theo quy tắc giả định, để người dùng tự cân nhắc (vị thế đang giữ). */
function SignalNote({ row }: { row: ForwardRow }) {
  const sig = row.signal;
  if (!sig) return null;
  return (
    <p className="m-0 text-[13px] text-fg-2">
      Quy tắc &quot;{sig.rule}&quot; ({SIDE_TEXT[sig.side].toLowerCase()}) đạt lần đầu ở đóng cửa {fmtDate(sig.date)}.{" "}
      {sig.sell_price != null ? (
        <>
          Nếu bán theo quy tắc: mở cửa {fmtDate(sig.sell_date)} giá <span className="font-mono">{fmtPrice(sig.sell_price)}</span>, lợi suất sau chi phí{" "}
          <span className={cx("font-mono font-semibold", signColor(sig.ret_pct))}>{fmtPct2(sig.ret_pct)}</span>.
        </>
      ) : (
        "Giá bán theo quy tắc là giá mở cửa phiên kế tiếp, chưa có."
      )}
    </p>
  );
}

function PositionCard({ row, busy, onDelete, onChanged }: { row: ForwardRow; busy: boolean; onDelete: () => void; onChanged: () => void }) {
  const [confirm, setConfirm] = useState(false);
  const [selling, setSelling] = useState<"profit" | "loss" | null>(null);
  const [undoing, setUndoing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cmp = row.comparison;
  const canSell = row.status === "holding";

  async function undo() {
    setUndoing(true);
    setError(null);
    try {
      await undoForwardSale(row.id);
      onChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Không bỏ được lệnh bán. Thử lại sau.");
    } finally {
      setUndoing(false);
    }
  }
  return (
    <article className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="flex flex-wrap items-center gap-2">
            <Link href={symbolHref(row.symbol)} className="font-mono text-base font-semibold hover:text-pos-hover">{row.symbol}</Link>
            <span className={cx("rounded bg-raised px-1.5 py-0.5 text-2xs whitespace-nowrap", row.status === "sold" ? "text-event" : "text-fg-2")}>{row.sale ? `Đã ${SIDE_TEXT[row.sale.side].toLowerCase()}` : STATUS[row.status]}</span>
            {row.status === "holding" && <RuleBadges row={row} />}
          </span>
          <span className="text-xs text-faint">
            {fmtInt(row.quantity)} cp · mua {fmtDate(row.buy_date)} giá {fmtPrice(row.buy_price)} · giá vốn {fmtMillion(row.cost_value)}
          </span>
        </div>
        <div className="flex items-center gap-3">
          {row.status !== "error" && row.pl != null && (
            <div className="text-right font-mono tabular-nums">
              <div className={cx("text-[15px] font-semibold", signColor(row.pl))}>{fmtMillion(row.pl, true)}</div>
              <div className={cx("text-xs", signColor(row.pl_pct))}>{fmtPct2(row.pl_pct)}</div>
            </div>
          )}
          {confirm ? (
            <span className="flex items-center gap-1.5 text-[13px]">
              Xóa?
              <Button variant="ghost" disabled={busy} onClick={() => setConfirm(false)}>Không</Button>
              <Button disabled={busy} onClick={onDelete} className="bg-neg! text-on-neg! hover:enabled:opacity-90">Xóa</Button>
            </span>
          ) : (
            <button
              type="button"
              onClick={() => setConfirm(true)}
              aria-label={`Xóa vị thế giả định ${row.symbol}`}
              title="Xóa vị thế"
              className="inline-grid size-11 flex-none cursor-pointer place-items-center rounded-lg text-muted hover:bg-raised hover:text-neg"
            >
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M4 7h16" /><path d="M10 11v6M14 11v6" /><path d="M6 7l1 13h10l1-13" /><path d="M9 7V4h6v3" />
              </svg>
            </button>
          )}
        </div>
      </div>

      {row.status === "error" && <p className="m-0 text-event">Không tải được dữ liệu: {row.error}</p>}
      {row.price != null && row.status !== "sold" && (
        <p className="m-0 text-[13px] text-fg-2">
          Giá đóng cửa <span className="font-mono">{fmtPrice(row.price)}</span> ngày {fmtDate(row.as_of)}
        </p>
      )}
      {row.status === "holding" && <SignalNote row={row} />}
      <RuleChips row={row} />
      {canSell && !selling && (
        <div className="flex flex-wrap gap-2">
          <Button variant="ghost" onClick={() => setSelling("profit")} className="text-pos">Chốt lãi</Button>
          <Button variant="ghost" onClick={() => setSelling("loss")} className="text-neg">Chốt lỗ</Button>
        </div>
      )}
      {canSell && selling && (
        <ManualSell
          title={`${SIDE_TEXT[selling]} ${row.symbol} (bán giả định, không phải lệnh thật)`}
          buyDate={row.buy_date}
          asOf={row.as_of ?? null}
          close={row.price ?? null}
          side={selling}
          submit={(d, p, n) => sellForwardPosition(row.id, selling, d, p, n)}
          onCancel={() => setSelling(null)}
          onDone={() => { setSelling(null); onChanged(); }}
        />
      )}
      {error && <p role="alert" className="m-0 text-neg">{error}</p>}

      {row.sale && cmp && (
        <SaleBlock row={row} undoing={undoing} onUndo={() => void undo()} saveNote={(n) => setForwardNote(row.id, n)} onChanged={onChanged} />
      )}
    </article>
  );
}

/** Lệnh chốt đã ghi: lợi suất, so với bán ngay khi quy tắc đạt, so với giữ tiếp ở từng mốc, nút Bỏ lệnh chốt. */
export function SaleBlock({ row, undoing, onUndo, saveNote, onChanged }: {
  row: ForwardRow;
  undoing: boolean;
  onUndo: () => void;
  /** Lưu ghi chú lý do chốt (#66) */
  saveNote: (note: string | null) => Promise<unknown>;
  onChanged: () => void;
}) {
  const cmp = row.comparison;
  if (!row.sale || !cmp) return null;
  return (
        <div className="flex flex-col gap-2 rounded-lg bg-sunken p-3">
          <p className="m-0 text-[13px]">
            {SIDE_TEXT[row.sale.side]} ngày {fmtDate(row.sale.sell_date)} giá <span className="font-mono">{fmtPrice(row.sale.sell_price)}</span>.{" "}
            Lợi suất sau chi phí <span className={cx("font-mono font-semibold", signColor(cmp.rule_ret_pct))}>{fmtPct2(cmp.rule_ret_pct)}</span>.
          </p>
          {cmp.vs_rule ? (
            <p className="m-0 text-[13px] text-fg-2">
              Nếu bán ngay khi quy tắc &quot;{cmp.vs_rule.rule}&quot; đạt ({fmtDate(cmp.vs_rule.date)}): mở cửa {fmtDate(cmp.vs_rule.sell_date)} giá{" "}
              <span className="font-mono">{fmtPrice(cmp.vs_rule.sell_price)}</span>, lợi suất {fmtPct2(cmp.vs_rule.ret_pct)}. Lệnh chốt{" "}
              {cmp.vs_rule.diff_pct >= 0 ? "hơn" : "kém"}{" "}
              <span className={cx("font-mono font-semibold", signColor(cmp.vs_rule.diff_pct))}>{fmtPct2(Math.abs(cmp.vs_rule.diff_pct)).replace("+", "")}</span>{" "}
              <span className="font-mono text-faint">({fmtMillion(cmp.vs_rule.diff_value, true)})</span>.
            </p>
          ) : (
            <p className="m-0 text-xs text-faint">Chưa có quy tắc nào đạt trước ngày chốt nên chưa so được với bán theo quy tắc.</p>
          )}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[...cmp.marks, cmp.now].map((m) => <MarkCell key={m.label} m={m} />)}
          </div>
          <p className="m-0 text-xs text-faint">
            Chênh lệch = lệnh chốt trừ giữ tiếp tới mốc đó; dương: bán có lợi hơn, âm: giữ tiếp có lợi hơn (không phải lỗ). Đã {fmtInt(cmp.sessions_since_sale)} phiên kể từ ngày bán.
          </p>
          <SaleNote key={row.sale.note ?? ""} note={row.sale.note} save={saveNote} onSaved={onChanged} />
          <div>
            <Button variant="ghost" disabled={undoing} onClick={onUndo}>{undoing ? "Đang bỏ…" : "Bỏ lệnh chốt"}</Button>
          </div>
        </div>
  );
}

export function ForwardTestView({ data }: { data: ForwardTest }) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const reload = () => startTransition(() => router.refresh());
  const full = data.rows.length >= data.limit;
  const [group, setGroup] = useState<Group>("holding");
  const totals = data.summary.groups;
  const sort = useSyncExternalStore(sortPref.subscribe, sortPref.read, sortPref.server);
  const query = useSyncExternalStore(queryPref.subscribe, queryPref.read, queryPref.server);
  const q = query.trim().toUpperCase();
  const chosenRule = useSyncExternalStore(rulePref.subscribe, rulePref.read, rulePref.server);
  const inGroup = data.rows.filter((r) => groupOf(r) === group);
  const ruleOptions = [...new Set(inGroup.flatMap((r) => rulesOf(r)))].sort((a, b) => a.localeCompare(b, "vi"));
  const rule = ruleOptions.includes(chosenRule) ? chosenRule : ""; // quy tắc đã nhớ không có trong thẻ này: không lọc
  const shown = sortRows(
    inGroup.filter((r) => (!q || r.symbol.includes(q)) && (!rule || rulesOf(r).includes(rule))),
    sort,
  );
  const filtering = !!q || !!rule;
  const current = GROUPS.find((g) => g.key === group)!;

  async function remove(id: number) {
    setBusy(id);
    setError(null);
    try {
      await deleteForwardPosition(id);
    } catch (err) {
      if (!(err instanceof ApiError && err.status === 404)) setError(err instanceof ApiError ? err.message : "Không xóa được. Thử lại sau.");
    } finally {
      setBusy(null);
      reload();
    }
  }

  return (
    <>
      <SetStatus kind="ok" text={data.as_of ? `Dữ liệu đến ${fmtDate(data.as_of)}` : "Chưa có vị thế"} />
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h1 className="m-0 w-full text-lg font-semibold sm:w-auto">Giả lập mua bán</h1>
        <span className={cx("text-[13px]", full ? "text-event" : "text-muted")}>{fmtInt(data.rows.length)}/{fmtInt(data.limit)} vị thế</span>
        <div className="flex items-center gap-2 max-sm:w-full sm:ml-auto">
          {data.rows.length > 0 && <ExportLink compact href={EXPORT_HREF.forward} title="Tải mọi vị thế giả định (đang giữ và đã chốt) kèm ghi chú, dạng CSV" />}
          <Button disabled={full} title={full ? "Đã đủ số vị thế giả định" : undefined} onClick={() => setAdding(true)} className={cx(BAR_BUTTON, "max-sm:flex-1")}>
            <PlusIcon />
            Thêm vị thế giả định
          </Button>
        </div>
      </div>
      <Banner notices={data.notices} warnings={[]} />
      {error && <p role="alert" className="m-0 text-neg">{error}</p>}

      {data.rows.length === 0 ? (
        <Card className="items-center gap-3 py-16 text-center">
          <h2 className="m-0 text-lg font-semibold">Chưa có vị thế giả định nào</h2>
          <p className="m-0 max-w-[560px] text-fg-2">
            Nhập một mã với giá mua, ngày mua và các quy tắc bán. Khi một quy tắc đạt theo giá đóng cửa, vị thế hiện nhãn Chốt lãi hoặc
            Chốt lỗ; bạn tự quyết chốt hay giữ. Sau khi chốt, trang so lệnh chốt với giữ tiếp và với bán ngay khi quy tắc đạt. Có thể chép quy tắc từ{" "}
            <Link href={RULE_SETS_HREF} className="text-pos underline underline-offset-2">Bộ quy tắc</Link>.
          </p>
          <Button onClick={() => setAdding(true)} className={BAR_BUTTON}>
            <PlusIcon />
            Thêm vị thế giả định
          </Button>
        </Card>
      ) : (
        <main className="flex flex-col gap-4 sm:gap-5">
          <Summary s={data.summary} costPct={data.cost_pct} />
          <UnderlineTabs
            label="Nhóm vị thế"
            tabs={GROUPS.map((g) => ({
              key: g.key,
              active: group === g.key,
              onClick: () => setGroup(g.key),
              label: (
                <>
                  {g.label} <span className="ml-1 font-mono text-[13px] text-faint">{fmtInt(totals[g.key].count)}</span>
                  {totals[g.key].cost > 0 && (
                    <span className={cx("ml-1.5 font-mono text-[13px] tabular-nums", signColor(totals[g.key].pl))}>{fmtMillion(totals[g.key].pl, true)}</span>
                  )}
                </>
              ),
            }))}
          />
          <section role="tabpanel" aria-label={current.label} className="flex flex-col gap-3 sm:gap-4">
            {totals[group].cost > 0 && <GroupTotal t={totals[group]} sold={group !== "holding"} />}
            {group === "sold" && <DisciplineCard d={data.summary.discipline} />}
            {(inGroup.length > 1 || filtering) && (
              <div className="flex flex-wrap items-center justify-end gap-x-4 gap-y-2">
                {filtering && (
                  <span className="mr-auto flex items-center gap-2 text-[13px] text-muted">
                    Đang lọc {fmtInt(shown.length)}/{fmtInt(inGroup.length)} vị thế
                    <Button
                      variant="ghost"
                      onClick={() => {
                        queryPref.write("");
                        rulePref.write("");
                      }}
                      className="h-8 px-2.5 text-[13px]"
                    >
                      Xóa bộ lọc
                    </Button>
                  </span>
                )}
                <label className="flex items-center gap-2 text-[13px] text-muted">
                  Mã
                  <input
                    value={query}
                    onChange={(e) => queryPref.write(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10))}
                    type="search"
                    placeholder="Lọc theo mã"
                    autoComplete="off"
                    spellCheck={false}
                    maxLength={10}
                    className="h-9 w-32 rounded-lg border border-line-strong bg-surface px-2 font-mono text-[13px] text-fg outline-none placeholder:font-sans placeholder:text-faint focus:border-pos"
                  />
                </label>
                {ruleOptions.length > 0 && (
                  <label className="flex min-w-0 items-center gap-2 text-[13px] text-muted">
                    Quy tắc
                    <select
                      value={rule}
                      onChange={(e) => rulePref.write(e.target.value)}
                      className="h-9 max-w-[260px] min-w-0 rounded-lg border border-line-strong bg-surface px-2 text-[13px] text-fg outline-none focus:border-pos"
                    >
                      <option value="">Tất cả quy tắc</option>
                      {ruleOptions.map((o) => <option key={o} value={o}>{o}</option>)}
                    </select>
                  </label>
                )}
                <label className="flex items-center gap-2 text-[13px] text-muted">
                  Sắp xếp
                  <select
                    value={sort}
                    onChange={(e) => sortPref.write(e.target.value as Sort)}
                    className="h-9 rounded-lg border border-line-strong bg-surface px-2 text-[13px] text-fg outline-none focus:border-pos"
                  >
                    {SORTS.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
                  </select>
                </label>
              </div>
            )}
            {shown.length === 0 ? (
              <p className="m-0 py-6 text-center text-muted">{filtering && inGroup.length ? "Không có vị thế nào khớp bộ lọc trong thẻ này." : current.empty}</p>
            ) : (
              shown.map((r) => <PositionCard key={r.id} row={r} busy={busy === r.id} onDelete={() => void remove(r.id)} onChanged={reload} />)
            )}
          </section>
          <p className="m-0 text-xs text-faint">
            Vị thế giả định chỉ để kiểm tra quy tắc, không phải lệnh thật và không phải khuyến nghị mua bán; dữ liệu này riêng của tài khoản,
            không gửi cho AI hay tin cảnh báo. Quy tắc theo cấu trúc Wyckoff và RS chưa dùng được ở đây.
          </p>
        </main>
      )}
      {adding && <ForwardDialog data={data} onClose={() => setAdding(false)} onSaved={() => { setAdding(false); reload(); }} />}
    </>
  );
}
