"use client";

// Bảng điều kiện lọc, chia nhóm dạng accordion: hai nhóm thường dùng (Cấu trúc Wyckoff, Sự kiện) mở sẵn, nhóm khác thu gọn
// và vẫn hiện số điều kiện đang dùng ở tiêu đề. Mọi thay đổi áp dụng ngay; logic lọc ở `lib/screener.ts`.
import { useId, useRef, useState, type ReactNode } from "react";
import { cx } from "@/components/ui/Card";
import {
  ANY_EVENT, CONFIDENCE_OPTIONS, EMPTY_FILTERS, EVENT_OPTIONS, NUM_FIELDS, PHASE_OPTIONS, STAGE_OPTIONS, STATUS_OPTIONS,
  type Filters, type NumField, type Op,
} from "@/lib/screener";

const SELECT = "h-8 rounded-md border bg-sunken px-2 text-[13px] text-fg outline-none transition-colors focus:border-pos";
const NUM_INPUT = "h-8 rounded-md border bg-sunken px-2 text-right font-mono text-[13px] tabular-nums text-fg outline-none transition-colors focus:border-pos";

/** "10", "-2,5", "1.234,5" -> số; rỗng -> null; sai -> undefined. */
export function parseNumber(raw: string): number | null | undefined {
  const t = raw.trim().replace(/\s/g, "");
  if (!t) return null;
  const s = t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : t;
  return /^[-+]?\d+(\.\d+)?$/.test(s) ? Number(s) : undefined;
}

const fmtInput = (x: number) => String(x).replace(".", ",");

type GroupId = "wyckoff" | "event" | "price" | "liquidity" | "portfolio";

/** Số điều kiện đang dùng của từng nhóm và cách bỏ cả nhóm (chỉ đặt lại giá trị về mặc định, không đổi logic lọc). */
const GROUPS: { id: GroupId; title: string; count: (f: Filters) => number; clear: (f: Filters) => Filters }[] = [
  {
    id: "wyckoff",
    title: "Cấu trúc Wyckoff",
    count: (f) => [f.stages.length, f.statuses.length, f.phases.length, f.minConfidence].filter(Boolean).length,
    clear: (f) => ({ ...f, stages: [], statuses: [], phases: [], minConfidence: 0 }),
  },
  {
    id: "event",
    title: "Sự kiện, thay đổi",
    count: (f) => Number(f.event != null) + Number(f.phaseChangedWithin != null),
    clear: (f) => ({ ...f, event: null, eventWithin: EMPTY_FILTERS.eventWithin, phaseChangedWithin: null }),
  },
  {
    id: "price",
    title: "Mức giá, xu hướng",
    count: (f) => NUM_FIELDS.filter((x) => x.group === "price" && f.num[x.key]).length,
    clear: (f) => ({ ...f, num: Object.fromEntries(Object.entries(f.num).filter(([k]) => NUM_FIELDS.find((x) => x.key === k)?.group !== "price")) }),
  },
  {
    id: "liquidity",
    title: "Thanh khoản",
    count: (f) => NUM_FIELDS.filter((x) => x.group === "liquidity" && f.num[x.key]).length,
    clear: (f) => ({ ...f, num: Object.fromEntries(Object.entries(f.num).filter(([k]) => NUM_FIELDS.find((x) => x.key === k)?.group !== "liquidity")) }),
  },
  {
    id: "portfolio",
    title: "Danh mục",
    count: (f) => Number(f.excludeHeld),
    clear: (f) => ({ ...f, excludeHeld: false }),
  },
];

/** Nhóm thường dùng: mở sẵn khi vào trang */
const OPEN_BY_DEFAULT: GroupId[] = ["wyckoff", "event"];

function Chevron({ open }: { open: boolean }) {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
      className={cx("flex-none text-faint transition-transform duration-150 motion-reduce:transition-none", open && "rotate-180")}>
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

/** Chiều cao hàng tiêu đề nhóm (px): các tiêu đề ghim chồng theo bội số này */
const HEAD_H = 40;

/** Một nhóm điều kiện. Tiêu đề ghim chồng trong vùng cuộn: nhóm đã cuộn qua ghim ở đỉnh, nhóm chưa tới ghim ở đáy, nên
 *  luôn thấy đủ các nhóm và số điều kiện đang dùng của từng nhóm. `index`, `total` để tính vị trí ghim. */
function Group({ title, count, open, onToggle, onClear, index, total, children }: {
  title: string;
  count: number;
  open: boolean;
  onToggle: () => void;
  onClear: () => void;
  index: number;
  total: number;
  children: ReactNode;
}) {
  const bodyId = useId();
  const ref = useRef<HTMLDivElement>(null);
  function toggle() {
    const el = ref.current;
    const scroller = el?.closest<HTMLElement>("[data-filter-scroll]");
    // Tiêu đề đang ghim ở đáy (nội dung nhóm nằm dưới vùng nhìn thấy): mở rồi cuộn tới nhóm, không chỉ mở ngầm bên dưới
    const below = el && scroller ? el.getBoundingClientRect().top > scroller.getBoundingClientRect().bottom - (total - index) * HEAD_H - 1 : false;
    onToggle();
    if (below && !open) requestAnimationFrame(() => el?.scrollIntoView({ block: "start", behavior: "smooth" }));
  }
  // Tiêu đề và thân là con trực tiếp của vùng cuộn (không bọc trong phần tử khác): sticky chỉ chạy trong phần tử cha,
  // bọc lại thì tiêu đề không ghim được ở đáy khi nhóm còn ở dưới vùng nhìn thấy.
  return (
    <>
      <div
        ref={ref}
        className={cx("sticky z-[2] flex items-center gap-1 bg-surface pr-2", index > 0 && "border-t border-line")}
        style={{ top: index * HEAD_H, bottom: (total - 1 - index) * HEAD_H, height: HEAD_H, scrollMarginTop: index * HEAD_H }}
      >
        <button
          type="button"
          aria-expanded={open}
          aria-controls={bodyId}
          onClick={toggle}
          className="group/g flex h-full min-w-0 flex-1 cursor-pointer items-center gap-2 bg-transparent pl-4 text-left"
        >
          <span className={cx("truncate text-[11.5px] font-semibold tracking-[0.07em] uppercase group-hover/g:text-fg", count || open ? "text-fg" : "text-fg-2")}>{title}</span>
          {/* Ô số luôn giữ chỗ để tiêu đề không nhảy khi bật, tắt điều kiện */}
          <span
            aria-label={count ? `${count} điều kiện đang dùng` : undefined}
            className={cx("inline-grid h-5 min-w-5 place-items-center rounded-full bg-pos-soft px-1.5 font-mono text-2xs font-semibold text-pos-hover tabular-nums", !count && "invisible")}
          >
            {count}
          </span>
          <span className="ml-auto"><Chevron open={open} /></span>
        </button>
        <button
          type="button"
          onClick={onClear}
          aria-label={`Bỏ điều kiện nhóm ${title}`}
          tabIndex={count ? 0 : -1}
          className={cx("h-7 cursor-pointer rounded-md px-2 text-xs text-muted hover:bg-raised hover:text-fg", !count && "invisible")}
        >
          Bỏ
        </button>
      </div>
      <div id={bodyId} hidden={!open} className="flex min-w-0 flex-col gap-3 bg-sunken/30 px-4 pt-1 pb-4">
        {children}
      </div>
    </>
  );
}

function ChipToggle<T extends string>({ options, picked, onChange, label }: {
  options: { id: T; label: string }[];
  picked: T[];
  onChange: (next: T[]) => void;
  label: string;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className={cx("text-xs", picked.length ? "font-medium text-fg" : "text-muted")}>{label}</div>
      <div role="group" aria-label={label} className="flex flex-wrap gap-1">
        {options.map((o) => {
          const on = picked.includes(o.id);
          return (
            <button
              key={o.id}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(on ? picked.filter((x) => x !== o.id) : [...picked, o.id])}
              className={cx(
                "inline-flex h-7 min-w-8 cursor-pointer items-center justify-center gap-1 rounded-full border px-2.5 text-xs transition-colors",
                on ? "border-pos/70 bg-pos-soft font-medium text-pos-hover" : "border-line text-fg-2 hover:border-line-strong hover:bg-raised hover:text-fg",
              )}
            >
              {on && (
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M5 12.5 10 17 19 7" />
                </svg>
              )}
              {o.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Ô số giữ chuỗi đang gõ; chỉ cập nhật bộ lọc khi chuỗi hợp lệ, xóa trắng là bỏ điều kiện. */
function NumberInput({ value, onCommit, label, className, active, placeholder = "—" }: {
  value: number | null;
  onCommit: (x: number | null) => void;
  label: string;
  className?: string;
  active?: boolean; // viền nhấn khi điều kiện đang dùng
  placeholder?: string;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? (value == null ? "" : fmtInput(value));
  const bad = draft != null && parseNumber(draft) === undefined;
  const on = active ?? value != null;
  return (
    <input
      inputMode="decimal"
      aria-label={label}
      aria-invalid={bad || undefined}
      placeholder={placeholder}
      value={shown}
      onChange={(e) => {
        setDraft(e.target.value);
        const x = parseNumber(e.target.value);
        if (x !== undefined) onCommit(x);
      }}
      onBlur={() => setDraft(null)}
      className={cx(NUM_INPUT, bad ? "border-neg" : on ? "border-pos bg-pos-soft/40" : "border-line-strong", "placeholder:text-faint", className)}
    />
  );
}

function NumRow({ field, filters, onChange }: { field: NumField; filters: Filters; onChange: (f: Filters) => void }) {
  const id = useId();
  const c = filters.num[field.key];
  const op: Op = c?.op ?? field.defaultOp;
  const set = (next: { op: Op; value: number | null }) =>
    onChange({ ...filters, num: { ...filters.num, [field.key]: next.value == null ? undefined : { op: next.op, value: next.value } } });
  return (
    <div className="grid grid-cols-[1fr_48px_84px] items-center gap-1.5 text-[13px]">
      <span id={id} className={cx("min-w-0", c ? "font-medium text-fg" : "text-fg-2")}>{field.label}</span>
      <select aria-label={`So sánh ${field.label}`} value={op} onChange={(e) => set({ op: e.target.value as Op, value: c?.value ?? null })}
        className={cx(SELECT, "px-1 text-center", c ? "border-pos" : "border-line-strong")}>
        <option value=">=">≥</option>
        <option value="<=">≤</option>
      </select>
      <NumberInput label={`${field.label} (${field.hint})`} placeholder={field.hint} value={c?.value ?? null} onCommit={(value) => set({ op, value })} />
    </div>
  );
}

export function FilterPanel({ filters, onChange, heldCount }: { filters: Filters; onChange: (f: Filters) => void; heldCount: number }) {
  const set = <K extends keyof Filters>(key: K, value: Filters[K]) => onChange({ ...filters, [key]: value });
  // Nhóm thường dùng mở sẵn; nhóm đang có điều kiện (bộ lọc đã lưu) cũng mở để thấy ngay giá trị
  const [open, setOpen] = useState<Set<GroupId>>(() => new Set(GROUPS.filter((g) => OPEN_BY_DEFAULT.includes(g.id) || g.count(filters) > 0).map((g) => g.id)));
  const toggle = (id: GroupId) => setOpen((s) => {
    const next = new Set(s);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
  });
  const body: Record<GroupId, ReactNode> = {
    wyckoff: (
      <>
        <ChipToggle label="Giai đoạn" options={STAGE_OPTIONS} picked={filters.stages} onChange={(v) => set("stages", v)} />
        <ChipToggle label="Trạng thái" options={STATUS_OPTIONS} picked={filters.statuses} onChange={(v) => set("statuses", v)} />
        <ChipToggle label="Pha" options={PHASE_OPTIONS} picked={filters.phases} onChange={(v) => set("phases", v)} />
        <label className={cx("flex items-center justify-between gap-2 text-[13px]", filters.minConfidence ? "font-medium text-fg" : "text-fg-2")}>
          Tin cậy tối thiểu
          <select value={filters.minConfidence} onChange={(e) => set("minConfidence", Number(e.target.value))}
            className={cx(SELECT, "font-normal", filters.minConfidence ? "border-pos" : "border-line-strong")}>
            {CONFIDENCE_OPTIONS.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
          </select>
        </label>
      </>
    ),
    event: (
      <>
        <div className={cx("flex flex-wrap items-center gap-2 text-[13px]", filters.event != null ? "text-fg" : "text-fg-2")}>
          Có
          <select
            aria-label="Sự kiện"
            value={filters.event ?? ""}
            onChange={(e) => set("event", e.target.value || null)}
            className={cx(SELECT, "min-w-0 flex-1", filters.event != null ? "border-pos" : "border-line-strong")}
          >
            <option value="">Không lọc</option>
            <option value={ANY_EVENT}>Bất kỳ sự kiện</option>
            {EVENT_OPTIONS.map((k) => <option key={k} value={k}>{k}</option>)}
          </select>
          trong
          <NumberInput
            label="Số phiên gần nhất có sự kiện"
            value={filters.eventWithin}
            onCommit={(x) => x != null && x > 0 && set("eventWithin", Math.round(x))}
            active={filters.event != null}
            className="w-12"
          />
          phiên
        </div>
        <label className={cx("flex items-center gap-2 text-[13px]", filters.phaseChangedWithin != null ? "text-fg" : "text-fg-2")}>
          <input
            type="checkbox"
            checked={filters.phaseChangedWithin != null}
            onChange={(e) => set("phaseChangedWithin", e.target.checked ? 5 : null)}
            className="size-[18px] flex-none accent-pos"
          />
          Vừa đổi pha trong
          <NumberInput
            label="Số phiên kể từ khi đổi pha"
            value={filters.phaseChangedWithin ?? 5}
            onCommit={(x) => x != null && x > 0 && set("phaseChangedWithin", Math.round(x))}
            active={filters.phaseChangedWithin != null}
            className="w-12"
          />
          phiên
        </label>
      </>
    ),
    price: NUM_FIELDS.filter((f) => f.group === "price").map((f) => <NumRow key={f.key} field={f} filters={filters} onChange={onChange} />),
    liquidity: NUM_FIELDS.filter((f) => f.group === "liquidity").map((f) => <NumRow key={f.key} field={f} filters={filters} onChange={onChange} />),
    portfolio: (
      <label className={cx("flex items-center gap-2 text-[13px]", filters.excludeHeld ? "text-fg" : "text-fg-2")}>
        <input type="checkbox" checked={filters.excludeHeld} onChange={(e) => set("excludeHeld", e.target.checked)} className="size-[18px] accent-pos" />
        Bỏ mã đang giữ (<span className="font-mono tabular-nums">{heldCount}</span> mã)
      </label>
    ),
  };
  return (
    <>
      {GROUPS.map((g, i) => (
        <Group key={g.id} title={g.title} count={g.count(filters)} open={open.has(g.id)} onToggle={() => toggle(g.id)} onClear={() => onChange(g.clear(filters))} index={i} total={GROUPS.length}>
          {body[g.id]}
        </Group>
      ))}
    </>
  );
}
