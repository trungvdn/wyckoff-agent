"use client";

// Chọn các bộ quy tắc (#38) gắn vào một mã. Mỗi bộ là một nhóm điều kiện riêng của mã.
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { ApiError, setSymbolRuleSets } from "@/lib/api";
import { RULE_SETS_HREF } from "@/lib/market";
import type { Portfolio } from "@/lib/types";

export function AttachSetsDialog({ symbol, sets, selected, onClose, onSaved }: {
  symbol: string;
  sets: Portfolio["rule_sets"];
  selected: number[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [picked, setPicked] = useState<Set<number>>(() => new Set(selected));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  function toggle(id: number, on: boolean) {
    setPicked((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  async function save() {
    setSaving(true);
    setError(null);
    try {
      await setSymbolRuleSets(symbol, [...picked]);
      onSaved();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Không lưu được. Thử lại sau.");
      setSaving(false);
    }
  }

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      className="m-auto w-[440px] max-w-[calc(100vw-32px)] rounded-xl border border-line bg-surface p-6 text-sm text-fg backdrop:bg-black/60"
    >
      <h2 id={titleId} className="m-0 text-lg font-semibold">Gắn bộ quy tắc cho <span className="font-mono">{symbol}</span></h2>
      <p className="mt-1.5 mb-0 text-[13px] text-muted">Mỗi bộ là một nhóm riêng: {symbol} đủ điều kiện chốt khi quy tắc riêng hoặc một bộ bất kỳ đủ.</p>
      {sets.length === 0 ? (
        <p className="mt-4 mb-0 rounded-lg bg-sunken px-3 py-2.5 text-fg-2">
          Chưa có bộ quy tắc nào. Tạo bộ ở trang <Link href={RULE_SETS_HREF} className="font-semibold text-fg underline underline-offset-2">Bộ quy tắc</Link>.
        </p>
      ) : (
        <fieldset className="m-0 mt-4 flex flex-col gap-2 border-0 p-0">
          <legend className="sr-only">Các bộ quy tắc</legend>
          {sets.map((s) => (
            <label key={s.id} className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg border border-line-strong px-3 py-2">
              <input type="checkbox" checked={picked.has(s.id)} onChange={(e) => toggle(s.id, e.target.checked)} className="size-[18px] flex-none accent-pos" />
              <span className="flex min-w-0 flex-col">
                <span className="font-semibold">{s.name}</span>
                <span className="text-xs text-muted">{s.count ? `${s.count} quy tắc` : "chưa có quy tắc nào"}</span>
              </span>
            </label>
          ))}
        </fieldset>
      )}
      {error && <p role="alert" className="mt-3 mb-0 text-neg">{error}</p>}
      <div className="mt-5 flex items-center justify-between gap-2">
        <Link href={RULE_SETS_HREF} className="text-[13px] text-muted underline-offset-2 hover:text-fg hover:underline">Quản lý bộ quy tắc</Link>
        <div className="flex gap-2">
          <Button variant="ghost" disabled={saving} onClick={() => ref.current?.close()}>Hủy</Button>
          {sets.length > 0 && <Button disabled={saving} onClick={() => void save()}>{saving ? "Đang lưu…" : "Lưu"}</Button>}
        </div>
      </div>
    </dialog>
  );
}
