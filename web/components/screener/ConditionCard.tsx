"use client";

// Một bước của phễu: tên điều kiện, phần chọn theo loại (khoảng số, nhóm, ngành, sự kiện, cờ), rồi số mã còn lại sau bước này.
// Số bên cạnh từng lựa chọn đếm trên các mã đang đi vào bước, nên biết trước chọn thêm thì được bao nhiêu.
import { Check, X } from "lucide-react";
import { useRef, useState } from "react";
import { cx } from "@/components/ui/Card";
import { fmtInt } from "@/lib/format";
import {
  EVENT_MAX, FIELDS, hasEvent, hasHnx, hnxToHose, isActive, isEvent, isRange, isSet, numValue, parseNumber, setValue,
  type Cond, type EventCond, type FilterContext, type FunnelStep, type SetCond,
} from "@/lib/screener";
import { fieldLabel, type TextContext } from "@/lib/screenerText";
import type { ScanRow } from "@/lib/types";
import { RangeHistogram } from "./RangeHistogram";
import { STAGE_DOT } from "./stageDot";

export type EditCond = (c: Cond, live?: boolean) => void;

const flip = (xs: string[], x: string) => (xs.includes(x) ? xs.filter((v) => v !== x) : [...xs, x]);

function Option({ on, count, dot, onClick, children }: { on: boolean; count: number; dot?: string; onClick: () => void; children: string }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick}
      className={cx("inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-[7px] border px-2 text-[12.5px] transition-colors max-wide:h-10 max-wide:px-2.5",
        on ? "border-attn bg-attn-soft font-medium text-fg" : "border-line-strong text-fg-2 hover:border-field-line hover:text-fg", !on && !count && "opacity-50")}>
      {dot && <span aria-hidden="true" className={cx("size-[7px] flex-none rounded-full", dot)} />}
      {children}
      <span className={cx("tabular-nums", on ? "text-attn" : "text-faint")}>{fmtInt(count)}</span>
    </button>
  );
}

/** Bộ lọc cũ còn chọn sàn HNX: nói vì sao không có mã nào và cho đổi bằng một lần bấm. */
function HnxNote({ cond, onEdit }: { cond: SetCond; onEdit: EditCond }) {
  return (
    <p className="mt-2 mb-0 text-xs leading-relaxed text-fg-2">
      Từ 28/12/2026 cổ phiếu HNX chuyển sang HOSE nên HNX không còn mã nào.{" "}
      <button type="button" onClick={() => onEdit(hnxToHose(cond))}
        className="cursor-pointer rounded font-medium text-attn underline underline-offset-2 hover:text-fg focus-visible:outline-2 focus-visible:outline-attn max-wide:-my-2.5 max-wide:inline-flex max-wide:min-h-10 max-wide:items-center">
        {cond.in.includes("HOSE") ? "Bỏ HNX" : "Đổi sang HOSE"}
      </button>
    </p>
  );
}

function SetBody({ cond, rows, onEdit }: { cond: SetCond; rows: ScanRow[]; onEdit: EditCond }) {
  return (
    <div className="mt-1.5 flex flex-wrap gap-1.5">
      {FIELDS[cond.id].options.filter((o) => !o.retired || cond.in.includes(o.id)).map((o) => (
        <Option key={o.id} on={cond.in.includes(o.id)} count={rows.filter((r) => setValue(r, cond.id) === o.id).length}
          dot={cond.id === "stage_group" ? STAGE_DOT[o.id as keyof typeof STAGE_DOT] : undefined} onClick={() => onEdit({ ...cond, in: flip(cond.in, o.id) })}>
          {o.label}
        </Option>
      ))}
    </div>
  );
}

/** Ngành: danh sách cuộn có ô chọn. Thứ tự (ngành đã chọn, rồi nhiều mã trước) chốt lúc mở, để dòng không nhảy khi bấm. */
function SectorBody({ cond, rows, sectors, onEdit }: { cond: SetCond; rows: ScanRow[]; sectors: ReadonlyMap<string, string>; onEdit: EditCond }) {
  const count = (id: string) => rows.filter((r) => r.sector === id).length;
  const [order] = useState(() => [...sectors.keys()].map((id) => ({ id, on: cond.in.includes(id), n: count(id) })).sort((a, b) => Number(b.on) - Number(a.on) || b.n - a.n).map((x) => x.id));
  const counts = new Map(order.map((id) => [id, count(id)]));
  const max = Math.max(1, ...counts.values());
  return (
    <div className="-mx-2 mt-1.5 max-h-44 overflow-y-auto overscroll-contain px-0.5 scroll-thin">
      {order.map((id) => {
        const on = cond.in.includes(id);
        const n = counts.get(id) ?? 0;
        return (
          <button key={id} type="button" aria-pressed={on} onClick={() => onEdit({ ...cond, in: flip(cond.in, id) })}
            className="grid h-7 w-full cursor-pointer grid-cols-[18px_minmax(0,1fr)_54px_26px] items-center gap-[7px] rounded-md px-1.5 text-left text-[12.5px] text-fg-2 hover:bg-raised max-wide:h-10">
            <span aria-hidden="true" className={cx("grid size-[15px] place-items-center rounded border-[1.5px]", on ? "border-attn bg-attn text-bg" : "border-field-line")}>
              {on && <Check className="size-3" strokeWidth={3.4} />}
            </span>
            <span className="truncate">{sectors.get(id)}</span>
            <span aria-hidden="true"><span className={cx("block h-[5px] rounded-full", on ? "bg-attn" : "bg-line-strong")} style={{ width: `${(n / max) * 100}%` }} /></span>
            <span className="text-right text-muted tabular-nums">{fmtInt(n)}</span>
          </button>
        );
      })}
    </div>
  );
}

function EventBody({ cond, rows, onEdit }: { cond: EventCond; rows: ScanRow[]; onEdit: EditCond }) {
  const [draft, setDraft] = useState<string | null>(null);
  const typed = useRef(false); // đã đổi số trong lần gõ này: các phím sau nằm chung một bước hoàn tác
  return (
    <>
      {FIELDS.event.sides.map((s) => (
        <div key={s.label} role="group" aria-label={s.label}>
          <div className="mt-2 mb-1 text-xs text-muted">{s.label}</div>
          <div className="flex flex-wrap gap-1.5">
            {s.options.map((o) => (
              <Option key={o.id} on={cond.in.includes(o.id)} count={rows.filter((r) => hasEvent(r, cond, o.id)).length} onClick={() => onEdit({ ...cond, in: flip(cond.in, o.id) })}>
                {o.label}
              </Option>
            ))}
          </div>
        </div>
      ))}
      <label className="mt-2.5 flex items-center gap-2 text-[12.5px] text-fg-2">
        {cond.in.length ? "Trong" : "Có sự kiện bất kỳ trong"}
        <input inputMode="numeric" aria-label="Số phiên gần nhất có sự kiện" value={draft ?? String(cond.within)}
          onChange={(e) => {
            setDraft(e.target.value);
            const x = parseNumber(e.target.value);
            if (x == null || x < 1 || x > EVENT_MAX || Math.round(x) === cond.within) return;
            onEdit({ ...cond, within: Math.round(x) }, typed.current);
            typed.current = true;
          }}
          onBlur={() => { setDraft(null); typed.current = false; }}
          className="h-7 w-12 rounded-md border border-field-line bg-sunken text-center text-[13px] text-fg tabular-nums outline-none focus:border-attn max-wide:h-10 max-wide:text-base" />
        phiên gần nhất
      </label>
      <label className="mt-2 flex cursor-pointer items-center gap-2 text-[12.5px] text-fg-2 max-wide:min-h-11">
        <input type="checkbox" checked={cond.confirmed} onChange={(e) => onEdit({ ...cond, confirmed: e.target.checked })} className="m-0 size-4 accent-attn" />
        Chỉ sự kiện đã xác nhận
      </label>
    </>
  );
}

function FlagNote({ cond, ctx, held }: { cond: Cond; ctx: FilterContext; held: number }) {
  const text = cond.id === "not_held" ? (held ? `Bạn đang giữ ${fmtInt(held)} mã ở Danh mục.` : "Bạn chưa ghi mã nào ở Danh mục nên điều kiện này không loại mã nào.")
    : ctx.watched == null ? "Chưa tải được danh sách theo dõi nên điều kiện này chưa áp dụng."
      : ctx.watched.size ? `Bạn đang theo dõi ${fmtInt(ctx.watched.size)} mã.` : "Bạn chưa theo dõi mã nào. Bấm ngôi sao cạnh mã để thêm.";
  return <p className="mt-1 mb-0 text-xs text-muted tabular-nums">{text}</p>;
}

/** Thanh còn lại sau một bước: phần đậm là mã còn lại, phần nhạt là mã vừa bị loại, trên tổng số mã đã quét. */
export function FlowBar({ total, input, output }: { total: number; input: number; output: number }) {
  const w = (n: number) => ({ width: `${total ? (n / total) * 100 : 0}%` });
  return (
    <div aria-hidden="true" className="relative mt-2 h-1.5 overflow-hidden rounded-full bg-raised">
      <span className="absolute inset-y-0 left-0 rounded-full bg-attn/30 transition-[width] duration-150 motion-reduce:transition-none" style={w(input)} />
      <span className="absolute inset-y-0 left-0 rounded-full bg-attn transition-[width] duration-150 motion-reduce:transition-none" style={w(output)} />
    </div>
  );
}

export function ConditionCard({ step, total, ctx, text, held, onEdit, onRemove }: {
  step: FunnelStep;
  total: number;
  ctx: FilterContext;
  text: TextContext;
  held: number;
  onEdit: EditCond;
  onRemove: () => void;
}) {
  const { cond, input, output } = step;
  const label = fieldLabel(cond.id, text);
  const lost = input.length - output.length;
  const missing = isRange(cond) ? input.filter((r) => numValue(r, cond.id) == null).length : 0;
  const noData = missing > 0 && `${fmtInt(missing)} mã chưa có số`;
  const result = !isActive(cond) ? ["chưa chọn gì", noData] : lost ? [`loại ${fmtInt(lost)}`, noData && `gồm ${noData}`] : ["không loại mã nào"];
  return (
    <section data-cond={cond.id} aria-label={label} className="border-t border-line pt-2.5 pb-3">
      <header className="flex min-h-[26px] items-center gap-1.5">
        <h3 className="m-0 mr-auto text-[13px] font-semibold text-fg">{label}</h3>
        <button type="button" data-remove onClick={onRemove} aria-label={`Bỏ điều kiện ${label}`} title="Bỏ điều kiện"
          className="-mr-1.5 grid size-7 flex-none cursor-pointer place-items-center rounded-md text-faint hover:bg-raised hover:text-fg max-wide:size-10">
          <X aria-hidden="true" className="size-3.5" strokeWidth={2.6} />
        </button>
      </header>
      {isRange(cond) ? <RangeHistogram cond={cond} rows={input} name={label} onEdit={onEdit} />
        : isEvent(cond) ? <EventBody cond={cond} rows={input} onEdit={onEdit} />
          : isSet(cond) ? (cond.id === "sector" ? <SectorBody cond={cond} rows={input} sectors={text.sectors} onEdit={onEdit} /> : <SetBody cond={cond} rows={input} onEdit={onEdit} />)
            : <FlagNote cond={cond} ctx={ctx} held={held} />}
      {hasHnx(cond) && <HnxNote cond={cond} onEdit={onEdit} />}
      <FlowBar total={total} input={input.length} output={output.length} />
      <div className="mt-1 flex justify-between text-xs text-muted tabular-nums">
        <span>còn <b className="font-semibold text-fg">{fmtInt(output.length)}</b> mã</span>
        <span>{result.filter(Boolean).join(", ")}</span>
      </div>
    </section>
  );
}
