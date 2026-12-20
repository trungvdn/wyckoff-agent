"use client";

import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/Card";
import { PlusIcon } from "@/components/ui/Icons";
import { ApiError, saveMacroLayout } from "@/lib/api";
import { macroValue } from "@/lib/macro";
import type { MacroIndicator, MacroOverview } from "@/lib/types";

const tool =
  "grid h-11 min-w-11 cursor-pointer place-items-center rounded-md border border-line-strong px-2 text-sm text-fg-2 " +
  "transition-colors hover:enabled:border-muted hover:enabled:text-fg disabled:cursor-not-allowed disabled:opacity-40 sm:h-8 sm:min-w-8";

/** Dòng khi tùy chỉnh, sửa ngay trong danh sách: số thứ tự, tên và giá trị, nút đưa lên, đưa xuống, bỏ (giữ ít nhất
 *  một chỉ số). Không chọn biểu đồ trong lúc sửa; biểu đồ đang xem vẫn ở bên phải. */
export function EditRow({ c, index, count, busy, onMove, onRemove }: {
  c: MacroIndicator; index: number; count: number; busy: boolean; onMove: (by: -1 | 1) => void; onRemove: () => void;
}) {
  return (
    <div role="group" aria-label={`Sửa thẻ ${c.name}`}
      className="grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 rounded-lg border border-dashed border-line-strong bg-surface py-2.5 pr-2.5 pl-3">
      <span className="w-5 text-center font-mono text-xs text-muted tabular-nums">{index + 1}</span>
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="text-sm leading-snug font-semibold text-fg">{c.name}</span>
        <span className="font-mono text-[11px] text-muted tabular-nums">{c.latest ? macroValue(c.latest.value, c.unit) : "Chưa có số liệu"}</span>
      </span>
      <span className="flex gap-1">
        <button type="button" className={tool} aria-label={`Đưa ${c.name} lên trước`} disabled={busy || index === 0} onClick={() => onMove(-1)}>↑</button>
        <button type="button" className={tool} aria-label={`Đưa ${c.name} ra sau`} disabled={busy || index === count - 1} onClick={() => onMove(1)}>↓</button>
        <button type="button" className={cx(tool, "hover:enabled:border-neg/60 hover:enabled:text-neg")} aria-label={`Bỏ thẻ ${c.name}`}
          disabled={busy || count === 1} onClick={onRemove}>×</button>
      </span>
    </div>
  );
}

/** Dòng "Thêm chỉ số" cuối danh sách: mở danh sách chỉ số trong danh mục chưa có trên trang. */
export function AddRow({ options, busy, onAdd }: { options: MacroOverview["catalog"]; busy: boolean; onAdd: (key: string) => void }) {
  const [open, setOpen] = useState(false);
  if (!options.length) return null;
  if (!open)
    return (
      <button type="button" disabled={busy} onClick={() => setOpen(true)}
        className="flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-line-strong text-sm text-fg-2 transition-colors hover:border-macro hover:text-fg disabled:cursor-progress">
        <PlusIcon className="size-4" />
        Thêm chỉ số
      </button>
    );
  return (
    <div role="group" aria-label="Chọn chỉ số để thêm" className="flex min-w-0 flex-col gap-2 rounded-lg border border-dashed border-macro/60 bg-surface p-3">
      <span className="flex items-center justify-between gap-2">
        <span className="text-sm font-semibold">Thêm chỉ số</span>
        <button type="button" className={tool} aria-label="Đóng danh sách" onClick={() => setOpen(false)}>×</button>
      </span>
      <ul className="m-0 flex max-h-72 list-none flex-col gap-1 overflow-y-auto p-0">
        {options.map((o) => (
          <li key={o.key}>
            <button type="button" disabled={busy} onClick={() => { onAdd(o.key); setOpen(false); }}
              className="flex w-full cursor-pointer flex-col gap-0.5 rounded-md px-2 py-2 text-left transition-colors hover:bg-raised disabled:cursor-progress">
              <span className="text-sm text-fg">{o.name}</span>
              <span className="text-xs text-muted">{o.desc}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function useMacroLayout(d: MacroOverview, onLayout: (data: MacroOverview) => void) {
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const cards = d.layout.cards;
  const options = d.catalog.filter((o) => !cards.includes(o.key));

  async function save(next: string[] | null) {
    setBusy(true);
    try {
      onLayout(await saveMacroLayout(d.region, next));
      setSaveError(null);
    } catch (err) {
      setSaveError(err instanceof ApiError ? err.message : "Không lưu được bố cục thẻ");
    } finally {
      setBusy(false);
    }
  }

  function move(i: number, by: -1 | 1) {
    const next = [...cards];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    void save(next);
  }

  return { busy, saveError, setSaveError, cards, options, save, move };
}

/** Sửa toàn bộ danh sách đã lưu, kể cả các thẻ ngoài lưới Tổng quan. */
export function MacroLayoutEditor({ data: d, onLayout, children, editing: shown, onEditing, hideHeader = false }: {
  data: MacroOverview; onLayout: (data: MacroOverview) => void; children: ReactNode;
  /** tùy chọn: trang tự giữ trạng thái đang sửa (Thế giới: nút Tùy chỉnh ở Tổng quan mở thẳng chế độ sửa ở tab Chỉ số) */
  editing?: boolean; onEditing?: (v: boolean) => void;
  /** Ẩn hàng "Thẻ Tổng quan · Tùy chỉnh" khi chưa sửa: trang tự đặt nút mở (Thế giới trên màn hẹp, nút cạnh ô chọn chỉ số);
   *  đang sửa vẫn hiện hàng này để có nút Xong. */
  hideHeader?: boolean;
}) {
  const [own, setOwn] = useState(false);
  const editing = shown ?? own;
  const setEditing = (v: boolean) => { if (onEditing) onEditing(v); else setOwn(v); };
  const { busy, saveError, setSaveError, cards, options, save, move } = useMacroLayout(d, onLayout);
  return (
    <>
      {(!hideHeader || editing) && <div className="flex flex-wrap items-center justify-between gap-1">
        <span className="text-xs font-semibold text-muted">Thẻ Tổng quan</span>
        <Button variant="ghost" className="h-8 px-2 text-xs" disabled={busy}
          onClick={() => { setEditing(!editing); setSaveError(null); }}>
          {editing ? "Xong" : "Tùy chỉnh"}
        </Button>
      </div>}
      {editing ? (
        <div role="group" aria-label="Danh sách thẻ" aria-busy={busy} className="flex min-w-0 flex-col gap-1">
          <p className="m-0 text-xs text-muted">Tự lưu khi thay đổi. Tổng quan hiện tối đa 8 thẻ, ưu tiên chỉ số đã ghim.</p>
          <Button variant="ghost" disabled={busy || !d.layout.custom} onClick={() => void save(null)}>
            Khôi phục mặc định
          </Button>
          {saveError && <p role="alert" className="m-0 text-sm text-neg">{saveError}</p>}
          {d.indicators.map((c, i) => (
            <EditRow key={c.key} c={c} index={i} count={cards.length} busy={busy} onMove={(by) => move(i, by)}
              onRemove={() => void save(cards.filter((k) => k !== c.key))} />
          ))}
          <AddRow options={options} busy={busy} onAdd={(k) => void save([...cards, k])} />
        </div>
      ) : children}
    </>
  );
}
