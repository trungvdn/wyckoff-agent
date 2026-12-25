"use client";

// Phễu điều kiện: mọi mã đã quét ở trên cùng, mỗi điều kiện lọc tiếp phần còn lại của điều kiện trước. Mọi thay đổi áp dụng ngay.
import { Plus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { fmtInt } from "@/lib/format";
import type { Cond, CondId, FilterContext, FunnelStep } from "@/lib/screener";
import type { TextContext } from "@/lib/screenerText";
import type { ScanRow } from "@/lib/types";
import { AddCondition } from "./AddCondition";
import { ConditionCard, FlowBar, type EditCond } from "./ConditionCard";

export function FunnelPanel({ rows, steps, ctx, text, held, onEdit, onAdd, onRemove }: {
  rows: ScanRow[];
  steps: FunnelStep[];
  ctx: FilterContext;
  text: TextContext;
  held: number;
  onEdit: EditCond;
  onAdd: (id: CondId) => void;
  onRemove: (id: CondId) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [adding, setAdding] = useState(false);
  // Thêm: đưa thẻ mới (cuối phễu) vào tầm nhìn, focus vào phần chọn của nó. Bỏ: focus nút bỏ của thẻ kế tiếp, hết thẻ thì nút
  // Thêm điều kiện, để người dùng bàn phím không bị đưa về đầu trang.
  const [go, setGo] = useState<{ id: CondId | null; added: boolean } | null>(null);
  useEffect(() => {
    if (!go) return;
    const card = go.id && box.current?.querySelector(`[data-cond="${go.id}"]`);
    if (go.added && card) card.scrollIntoView({ block: "nearest" });
    const target = !card ? box.current?.querySelector("[data-add]") : ((go.added && card.querySelector("[role=slider], [aria-pressed]")) || card.querySelector("[data-remove]"));
    (target as HTMLElement | null | undefined)?.focus({ preventScroll: go.added });
  }, [go]);
  function remove(id: CondId) {
    const i = steps.findIndex((s) => s.cond.id === id);
    setGo({ id: (steps[i + 1] ?? steps[i - 1])?.cond.id ?? null, added: false });
    onRemove(id);
  }
  return (
    <div ref={box} className="px-4 pt-3 pb-4">
      <div className="pb-3">
        <div className="flex items-baseline justify-between text-[13px] tabular-nums"><span>Mọi mã đã quét</span><b className="font-semibold">{fmtInt(rows.length)}</b></div>
        <FlowBar total={rows.length} input={rows.length} output={rows.length} />
      </div>
      {steps.map((s) => (
        <ConditionCard key={s.cond.id} step={s} total={rows.length} ctx={ctx} text={text} held={held} onEdit={onEdit as (c: Cond, live?: boolean) => void} onRemove={() => remove(s.cond.id)} />
      ))}
      <button type="button" data-add onClick={() => setAdding(true)}
        className="mt-1 flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-[9px] border border-dashed border-field-line text-[13px] font-medium text-fg-2 hover:border-attn hover:text-fg max-wide:h-11">
        <Plus aria-hidden="true" className="size-4" />Thêm điều kiện
      </button>
      {adding && (
        <AddCondition rows={rows} used={new Set(steps.map((s) => s.cond.id))} text={text} onClose={() => setAdding(false)}
          onPick={(id) => { onAdd(id); setGo({ id, added: true }); }} />
      )}
    </div>
  );
}
