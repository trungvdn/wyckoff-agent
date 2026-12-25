"use client";

// Lưu bộ lọc hiện tại, hai chế độ tách bạch:
// - "new": tạo bộ lọc mới (POST). Tên trùng một bộ lọc khác thì báo ngay khi gõ và cho chuyển sang cập nhật bộ lọc đó.
// - "update": ghi đè bộ lọc đang chọn (PUT), đổi tên được; tên trùng bộ lọc khác thì chặn.
// Server vẫn kiểm tra trùng tên (409) nên báo lỗi của server giữ nguyên.
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/Card";
import { ApiError, saveFilter } from "@/lib/api";
import type { Filters } from "@/lib/screener";
import type { SavedFilter } from "@/lib/types";

export type SaveMode = "new" | "update";

const sameName = (a: string, b: string) => a.trim().toLocaleLowerCase("vi") === b.trim().toLocaleLowerCase("vi");

export function SaveFilterDialog({ mode: initialMode, filters, summary, suggested = "", current, saved, onClose, onSaved }: {
  mode: SaveMode;
  filters: Filters;
  /** Mỗi điều kiện đang dùng một câu ngắn */
  summary: string[];
  /** Tên điền sẵn khi lưu mới (tên bộ lọc có sẵn đang chọn) */
  suggested?: string;
  /** Bộ lọc đang chọn (bắt buộc với "update") */
  current: SavedFilter | null;
  /** Mọi bộ lọc đã lưu, để báo trùng tên */
  saved: SavedFilter[];
  onClose: () => void;
  onSaved: (saved: SavedFilter) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const nameId = useId();
  const hintId = useId();
  // Đích ghi đè: bộ lọc đang chọn, hoặc bộ lọc trùng tên người dùng chọn cập nhật
  const [target, setTarget] = useState<SavedFilter | null>(initialMode === "update" ? current : null);
  const [name, setName] = useState(initialMode === "update" ? (current?.name ?? "") : suggested.slice(0, 60));
  const [notify, setNotify] = useState(initialMode === "update" ? (current?.notify ?? false) : true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const mode: SaveMode = target ? "update" : "new";

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  const trimmed = name.trim();
  const clash = trimmed ? saved.find((f) => f.id !== target?.id && sameName(f.name, trimmed)) ?? null : null;
  const canSubmit = !!trimmed && !clash && !saving;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!trimmed) {
      setError("Cần đặt tên cho bộ lọc.");
      return;
    }
    if (clash) return;
    setSaving(true);
    setError(null);
    try {
      onSaved(await saveFilter(trimmed, filters, notify, target?.id));
      ref.current?.close();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Không lưu được. Thử lại sau.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      className="m-auto w-[460px] max-w-[calc(100vw-32px)] rounded-xl border border-line bg-surface p-0 text-sm text-fg backdrop:bg-black/60"
    >
      <form onSubmit={(e) => void submit(e)} className="flex flex-col">
        <div className="flex flex-col gap-1 border-b border-line px-6 pt-5 pb-4">
          <h2 id={titleId} className="m-0 text-lg font-semibold">
            {mode === "update" ? "Cập nhật bộ lọc" : "Lưu bộ lọc mới"}
          </h2>
          <p className="m-0 text-[13px] text-muted">
            {mode === "update"
              ? <>Ghi đè điều kiện của <span className="font-medium text-fg">“{target?.name}”</span> bằng điều kiện đang dùng.</>
              : "Tạo một bộ lọc mới, bộ lọc đã lưu khác giữ nguyên."}
          </p>
        </div>

        <div className="flex flex-col gap-4 px-6 py-5">
          <div className="flex flex-col gap-1.5">
            <label htmlFor={nameId} className="text-[13px] text-fg-2">Tên bộ lọc</label>
            <input
              id={nameId}
              autoFocus
              maxLength={60}
              value={name}
              placeholder="Ví dụ: Spring gần đây, thanh khoản tốt"
              aria-invalid={clash ? true : undefined}
              aria-describedby={hintId}
              onChange={(e) => { setName(e.target.value); setError(null); }}
              className={cx(
                "h-11 rounded-lg border bg-sunken px-3 text-[15px] text-fg outline-none placeholder:text-faint focus:border-pos",
                clash ? "border-notice-warn" : "border-line-strong",
              )}
            />
            {/* Dòng gợi ý cao cố định: báo trùng tên không đẩy nút xuống */}
            <div id={hintId} aria-live="polite" className="min-h-10 text-[13px]">
              {clash ? (
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border border-notice-warn/50 bg-notice-warn/10 px-2.5 py-1.5 text-fg">
                  <span>Đã có bộ lọc tên “{clash.name}”.</span>
                  {mode === "new" ? (
                    <button type="button" onClick={() => { setTarget(clash); setName(clash.name); setNotify(clash.notify); }} className="cursor-pointer font-semibold text-pos-hover underline-offset-2 hover:underline">
                      Cập nhật bộ lọc đó
                    </button>
                  ) : <span className="text-muted">Chọn tên khác.</span>}
                </div>
              ) : (
                <span className="text-faint tabular-nums">{trimmed.length}/60 ký tự</span>
              )}
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <div className="text-[13px] text-fg-2">
              Điều kiện sẽ lưu <span className="font-mono text-muted tabular-nums">· {summary.length}</span>
            </div>
            {summary.length ? (
              <ul className="m-0 flex max-h-28 list-none flex-wrap gap-1.5 overflow-y-auto p-0">
                {summary.map((s) => (
                  <li key={s} className="inline-flex min-h-7 items-center rounded-[7px] bg-attn-soft px-2.5 py-1 text-xs text-fg tabular-nums">{s}</li>
                ))}
              </ul>
            ) : (
              <p className="m-0 text-[13px] text-muted">Chưa có điều kiện nào: bộ lọc sẽ hiện mọi mã.</p>
            )}
          </div>

          <label className="flex min-h-11 cursor-pointer items-start gap-2.5">
            <input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} className="mt-0.5 size-4 flex-none cursor-pointer accent-attn" />
            <span className="flex flex-col gap-0.5">
              <span className="text-[13px] text-fg">Báo ở chuông khi có mã mới khớp</span>
              <span className="text-xs text-muted">Mỗi phiên tối đa một tin, sau lượt quét cuối ngày.</span>
            </span>
          </label>

          {error && <p role="alert" className="m-0 text-[13px] text-neg">{error}</p>}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line px-6 py-4">
          {mode === "update" && initialMode === "new" && (
            <button type="button" onClick={() => { setTarget(null); setName(""); setNotify(true); }} className="mr-auto h-9 cursor-pointer rounded-lg px-2 text-[13px] text-muted hover:text-fg">
              ← Lưu thành bộ lọc mới
            </button>
          )}
          <Button variant="ghost" disabled={saving} onClick={() => ref.current?.close()}>Hủy</Button>
          <Button type="submit" disabled={!canSubmit}>
            {saving ? "Đang lưu…" : mode === "update" ? "Cập nhật" : "Lưu mới"}
          </Button>
        </div>
      </form>
    </dialog>
  );
}
