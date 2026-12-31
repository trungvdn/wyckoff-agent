"use client";

// Thành phần dùng chung của khung Quản trị (/quan-tri), theo mockup đã duyệt 31/12/2026: thẻ bo 12px, nút cao 36px (44px ở màn
// hẹp để đủ vùng chạm), trạng thái là chấm màu kèm chữ, bảng cuộn ngang trong thẻ. Màu lấy từ token trong globals.css.
import { useEffect, useId, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { axisTicks } from "@/lib/admin";
import { ApiError } from "@/lib/api";

export const errText = (err: unknown) => (err instanceof ApiError ? err.message : "Có lỗi, thử lại sau.");

export const INPUT = "h-10 min-w-0 rounded-lg border border-line-strong bg-sunken px-3 text-fg outline-none placeholder:text-faint focus:border-attn max-[820px]:h-11";
export const LINK = "cursor-pointer text-[13px] font-medium text-attn underline-offset-2 hover:underline max-[820px]:min-h-11 max-[820px]:inline-flex max-[820px]:items-center";

const BTN = {
  ghost: "border-line-strong hover:enabled:border-muted",
  primary: "border-pos bg-pos text-on-pos hover:enabled:border-pos-hover hover:enabled:bg-pos-hover",
  danger: "border-neg bg-neg text-on-neg hover:enabled:opacity-90",
  /** mở hộp xác nhận của thao tác không mong muốn (Khóa, Loại): chữ đỏ, nền trống */
  quiet: "border-line-strong text-neg hover:enabled:border-neg",
};

export function Btn({ kind = "ghost", className, type = "button", ...rest }: ComponentProps<"button"> & { kind?: keyof typeof BTN }) {
  return (
    <button
      type={type}
      className={cx(
        "h-9 cursor-pointer rounded-lg border px-3.5 text-center text-[13px] font-semibold whitespace-nowrap transition-colors max-[820px]:h-11",
        "disabled:cursor-not-allowed disabled:opacity-45", BTN[kind], className,
      )}
      {...rest}
    />
  );
}

export type Tone = "ok" | "wait" | "bad" | "off";
const TONE: Record<Tone, string> = { ok: "text-pos", wait: "text-event", bad: "text-neg", off: "text-muted" };

export function Dot({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <span className={cx("inline-flex items-center gap-[7px] text-[13px] font-medium whitespace-nowrap", TONE[tone])}>
      <span aria-hidden="true" className="size-[7px] flex-none rounded-full bg-current" />
      {children}
    </span>
  );
}

export function Panel({ title, note, action, label, children }: {
  title?: ReactNode; note?: ReactNode; action?: ReactNode; label?: string; children: ReactNode;
}) {
  const id = useId();
  return (
    <section aria-labelledby={title ? id : undefined} aria-label={title ? undefined : label} className="min-w-0 overflow-hidden rounded-xl border border-line bg-surface">
      {title && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-5 pt-4 pb-3 max-[820px]:px-4">
          <h2 id={id} className="m-0 mr-auto text-[15px] font-semibold">{title}</h2>
          {note && <span className="text-[13px] text-muted">{note}</span>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="m-0 border-t border-line px-5 py-9 text-center text-muted">{children}</p>;
}

/** Tải lỗi trong một thẻ: câu báo và nút Thử lại. */
export function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-center gap-3 border-t border-line px-5 py-9 text-center">
      <p className="m-0 text-muted">{message}</p>
      <Btn onClick={onRetry}>Thử lại</Btn>
    </div>
  );
}

export function Avatar({ text, large }: { text: string; large?: boolean }) {
  return (
    <span aria-hidden="true" className={cx("grid flex-none place-items-center rounded-full bg-raised font-semibold text-fg-2", large ? "size-11 text-[15px]" : "size-8 text-xs")}>
      {text}
    </span>
  );
}

/** Hàng nút lọc, có số đếm khi cần. */
export function Chips<T extends string>({ label, value, options, onChange }: {
  label: string; value: T; options: { id: T; label: string; count?: string }[]; onChange: (v: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
      {options.map((o) => (
        <button
          key={o.id} type="button" aria-pressed={o.id === value} onClick={() => onChange(o.id)}
          className={cx(
            "h-[34px] cursor-pointer rounded-full border px-3 text-[13px] font-medium whitespace-nowrap transition-colors max-[820px]:h-11",
            o.id === value ? "border-attn bg-attn-soft text-fg" : "border-line text-muted hover:text-fg",
          )}
        >
          {o.label}{o.count != null && <span className={cx("ml-1.5", o.id === value ? "text-fg-2" : "text-faint")}>{o.count}</span>}
        </button>
      ))}
    </div>
  );
}

const KPI_GRID = "grid grid-cols-4 max-[1100px]:grid-cols-2 max-[1100px]:[&>*:nth-child(2)]:border-r-0 max-[1100px]:[&>*:nth-child(n+3)]:border-t";
const KPI = "flex min-w-0 flex-col gap-[3px] border-r border-line px-5 pt-[18px] pb-4 text-left last:border-r-0 max-[820px]:p-3.5";
const KPI_VALUE = "text-[27px] leading-tight font-semibold tracking-[-0.02em] whitespace-nowrap max-[1280px]:text-[23px] max-[820px]:text-[18px]";

export type Kpi = { label: string; value: string; sub: string };

/** Dải bốn số ở đầu trang. */
export function Strip({ items }: { items: Kpi[] }) {
  return (
    <section aria-label="Số chính" className="overflow-hidden rounded-xl border border-line bg-surface">
      <dl className={cx("m-0", KPI_GRID)}>
        {items.map((k) => (
          <div key={k.label} className={KPI}>
            <dt className="text-[13px] font-medium text-muted">{k.label}</dt>
            <dd className={cx("m-0", KPI_VALUE)}>{k.value}</dd>
            <dd className="m-0 text-xs text-muted">{k.sub}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** Dải bốn số là nút: chọn số nào thì biểu đồ bên dưới đổi theo. */
export function PickStrip<T extends string>({ items, value, onChange }: { items: (Kpi & { id: T })[]; value: T; onChange: (v: T) => void }) {
  return (
    <div role="group" aria-label="Chọn số để xem biểu đồ" className={cx("border-b border-line", KPI_GRID)}>
      {items.map((k) => {
        const on = k.id === value;
        return (
          <button
            key={k.id} type="button" aria-pressed={on} onClick={() => onChange(k.id)}
            className={cx(KPI, "relative cursor-pointer transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-attn", on ? "bg-surface" : "bg-sunken hover:bg-grid")}
          >
            {on && <span aria-hidden="true" className="absolute inset-x-0 top-0 h-0.5 bg-attn" />}
            <span className={cx("text-[13px] font-medium", on ? "text-fg" : "text-muted")}>{k.label}</span>
            <span className={KPI_VALUE}>{k.value}</span>
            <span className="text-xs text-muted">{k.sub}</span>
          </button>
        );
      })}
    </div>
  );
}

export type Bar = { key: string; value: number; axis: string; full: string };

/** Biểu đồ cột một chuỗi: cột `now` đậm hơn, rê chuột hoặc chạm hiện số. Bảng ẩn cho trình đọc màn hình. */
export function BarChart({ bars, now, format, tick, whole, label, empty }: {
  bars: Bar[]; now: string; format: (v: number) => string; tick: (v: number) => string; whole?: boolean; label: string; empty: string;
}) {
  const [tapped, setTapped] = useState<string | null>(null); // màn cảm ứng không có rê chuột: chạm một cột để giữ số, chạm lại thì ẩn
  const max = Math.max(0, ...bars.map((b) => b.value));
  if (max <= 0) return <Empty>{empty}</Empty>;
  const ticks = axisTicks(max, whole);
  const top = ticks[ticks.length - 1];
  return (
    <figure className="relative m-0">
      <div aria-hidden="true">
        <div className="relative mt-2 mr-5 ml-[72px] h-52 max-[820px]:ml-[62px]">
          {ticks.map((t) => (
            <div key={t} className="absolute inset-x-0 border-t border-grid" style={{ bottom: `${(t / top) * 100}%` }}>
              <span className="absolute -top-[9px] right-full mr-2.5 text-xs whitespace-nowrap text-faint">{tick(t)}</span>
            </div>
          ))}
          <div className="absolute inset-0 flex">
            {bars.map((b, i) => (
              <div
                key={b.key} onClick={() => setTapped(tapped === b.key ? null : b.key)} onPointerLeave={(e) => { if (e.pointerType === "mouse") setTapped(null); }}
                className={cx("group relative flex min-w-0 flex-1 items-end justify-center hover:bg-grid", tapped === b.key && "bg-grid")}
              >
                <div
                  className={cx("w-[62%] max-w-[30px] rounded-t bg-attn group-hover:opacity-100", b.key === now ? "opacity-100" : "opacity-60")}
                  style={{ height: `${(b.value / top) * 100}%` }}
                />
                <div className={cx(
                  "pointer-events-none absolute top-0 z-[3] rounded-lg border border-line-strong bg-raised px-2.5 py-1.5 text-xs whitespace-nowrap text-muted group-hover:block",
                  tapped === b.key ? "block" : "hidden",
                  i < bars.length / 2 ? "left-0" : "right-0",
                )}>
                  <b className="block text-sm font-semibold text-fg">{format(b.value)}</b>{b.full}
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="mt-2 mr-5 mb-[18px] ml-[72px] flex text-xs text-faint max-[820px]:ml-[62px]">
          {bars.map((b) => <span key={b.key} className="flex h-[18px] w-0 flex-1 justify-center whitespace-nowrap">{b.axis}</span>)}
        </div>
      </div>
      <figcaption className="sr-only">
        <table>
          <caption>{label}</caption>
          <tbody>{bars.map((b) => <tr key={b.key}><th scope="row">{b.full}</th><td>{format(b.value)}</td></tr>)}</tbody>
        </table>
      </figcaption>
    </figure>
  );
}

export const TD = "border-b border-line px-3 py-[11px] whitespace-nowrap first:pl-5 last:pr-5 max-[820px]:first:pl-4 max-[820px]:last:pr-4";
export type Col = { label: string; width: string; right?: boolean; /** Cột nút: tên chỉ cho trình đọc màn hình */ hidden?: boolean };

export function DataTable({ cols, minWidth, label, className, children }: { cols: Col[]; minWidth: number; label: string; className?: string; children: ReactNode }) {
  return (
    // relative: chữ ẩn (sr-only) định vị tuyệt đối nằm trong khung cuộn, không làm trang tràn ngang
    <div className={cx("relative overflow-x-auto", className)}>
      <table aria-label={label} className="w-full border-separate border-spacing-0 text-sm" style={{ minWidth }}>
        <thead>
          <tr>
            {cols.map((c) => (
              <th
                key={c.label} scope="col" style={{ width: c.width }}
                className={cx("border-y border-line bg-sunken px-3 py-[9px] text-xs font-medium whitespace-nowrap text-muted first:pl-5 last:pr-5 max-[820px]:first:pl-4 max-[820px]:last:pr-4", c.right ? "text-right" : "text-left")}
              >
                {c.hidden ? <span className="sr-only">{c.label}</span> : c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="[&>tr:last-child>td]:border-b-0 [&>tr:hover>td]:bg-grid">{children}</tbody>
      </table>
    </div>
  );
}

export function Meter({ pct }: { pct: number }) {
  return (
    <div aria-hidden="true" className="h-1.5 overflow-hidden rounded-full bg-raised">
      <div className="h-full rounded-full bg-attn" style={{ width: `${Math.min(100, Math.max(0, pct))}%` }} />
    </div>
  );
}

export function KeyValue({ k, children }: { k: ReactNode; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-4 border-b border-line py-[9px] last:border-b-0">
      <dt className="flex-none text-muted">{k}</dt>
      <dd className="m-0 min-w-0 text-right font-medium wrap-anywhere">{children}</dd>
    </div>
  );
}

export function RowsSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div role="status" aria-label="Đang tải" className="flex flex-col gap-3 border-t border-line p-5">
      {Array.from({ length: rows }, (_, i) => <Skeleton key={i} className="h-8" />)}
    </div>
  );
}

export type Confirm = {
  title: string;
  body: string;
  action: string;
  danger?: boolean;
  /** Cần nhập lý do trước khi xác nhận (loại khỏi giải thưởng) */
  needReason?: boolean;
  /** Lỗi thì ném ra: hộp giữ nguyên và báo lỗi để bấm lại */
  run: (reason: string) => Promise<void>;
};

/** Hộp xác nhận của mọi thao tác ghi. Esc và Hủy đóng hộp, trừ lúc đang gửi. */
export function ConfirmDialog({ ask, onClose }: { ask: Confirm; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  // Nút bị khóa trong lúc gửi nên mất focus: gửi lỗi thì trả focus về nút để bấm lại
  useEffect(() => { if (error) submit.current?.focus(); }, [error]);

  async function run() {
    setBusy(true);
    setError(null);
    try {
      await ask.run(reason.trim());
      ref.current?.close();
    } catch (err) {
      setError(errText(err));
      setBusy(false);
    }
  }

  return (
    <dialog
      ref={ref} role="alertdialog" aria-labelledby={`${id}t`} aria-describedby={`${id}b`} onClose={onClose}
      onCancel={(e) => { if (busy) e.preventDefault(); }}
      className="m-auto w-[460px] max-w-[calc(100vw-32px)] rounded-[14px] border border-line-strong bg-surface p-6 text-sm text-fg tabular-nums shadow-2xl backdrop:bg-black/60"
    >
      <h2 id={`${id}t`} className="m-0 text-[17px] font-semibold wrap-anywhere">{ask.title}</h2>
      <p id={`${id}b`} className="m-0 mt-2.5 text-muted">{ask.body}</p>
      {ask.needReason && (
        <label className="mt-3 flex flex-col gap-[5px]">
          <span className="text-xs text-muted">Lý do (ghi vào nhật ký, người chơi không thấy)</span>
          <input className={INPUT} maxLength={200} value={reason} disabled={busy} onChange={(e) => setReason(e.target.value)} />
        </label>
      )}
      {error && <p role="alert" className="m-0 mt-3 text-neg">{error}</p>}
      <div className="mt-5 flex justify-end gap-2">
        <Btn disabled={busy} onClick={() => ref.current?.close()}>Hủy</Btn>
        <Btn ref={submit} kind={ask.danger ? "danger" : "primary"} disabled={busy || (ask.needReason && !reason.trim())} onClick={() => void run()}>
          {busy ? "Đang làm…" : ask.action}
        </Btn>
      </div>
    </dialog>
  );
}
