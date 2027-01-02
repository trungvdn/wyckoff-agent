"use client";

// Tab Ghi chú ở cột phải: mục lục để tìm ghi chú cũ của mã. Viết và sửa luôn ở trên biểu đồ (ChartNotes.tsx).
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { noteIndex, searchNotes, type ChartNote } from "@/lib/chartNotes";
import { fmtDate, fmtDateTime, fmtInt, fmtPrice } from "@/lib/format";
import type { Analysis } from "@/lib/types";
import { ProIcon } from "./ProIcon";
import css from "./Pro.module.css";
import type { ChartNotes, NoteMessage } from "./useChartNotes";

const SEARCH_FROM = 4;       // ít hơn thì nhìn là thấy hết, không cần ô tìm
const MESSAGE_MS = 10_000;

export function NotesPanel({ data: d, notes, onWrite, onEdit, onLocate }: {
  data: Analysis; notes: ChartNotes; onWrite: () => void; onEdit: (n: ChartNote) => void;
  /** Đưa biểu đồ tới phiên của ghi chú và mở ghi chú đó */
  onLocate: (n: ChartNote) => void;
}) {
  const [query, setQuery] = useState("");
  const { status, list } = notes;
  const found = searchNotes(list, query);
  return (
    <>
      <div className={css.between}>
        <h3>Ghi chú {d.symbol}{status === "ready" && list.length > 0 && <span className="tabular-nums"> ({fmtInt(list.length)})</span>}</h3>
        <button type="button" onClick={onWrite} className={css.link}><ProIcon name="pen" size={14} />Viết ghi chú</button>
      </div>
      <p className={cx(css.small, "mb-2!")}>Chỉ bạn xem được. Không gửi cho AI.</p>
      {status === "loading" ? <div role="status" aria-label="Đang tải ghi chú">{[0, 1, 2].map((i) => <Skeleton key={i} className="mt-3 h-[92px]" />)}</div>
        : status === "error" ? (
          <div role="alert">
            <p className="mb-3! text-neg">{notes.error}</p>
            <button type="button" onClick={notes.reload} className={css.outline}>Thử lại</button>
          </div>
        ) : !list.length ? <p>Chưa có ghi chú nào về {d.symbol}. Bấm Viết ghi chú, hoặc chọn công cụ Ghi chú ở thanh vẽ rồi bấm vào một nến.</p> : (
          <>
            {list.length >= SEARCH_FROM && (
              <label className={cx(css.search, css.noteSearch)}>
                <ProIcon name="search" size={16} />
                <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Tìm trong ghi chú" placeholder="Tìm nội dung hoặc ngày" />
              </label>
            )}
            {!found.length && <p role="status">Không có ghi chú nào khớp “{query.trim()}”.</p>}
            <ul className={css.noteList}>
              {found.map((n) => {
                const i = noteIndex(d.bars, n.day, d.timeframe), day = fmtDate(n.day);
                return (
                  <li key={n.id}>
                    <div className={css.noteDay}><b>{day}</b>{i >= 0 && <span>đóng cửa {fmtPrice(d.bars[i].c)}</span>}</div>
                    <p>{n.text}</p>
                    <small>Viết {fmtDateTime(n.created)}{n.updated.slice(0, 16) !== n.created.slice(0, 16) && `, sửa ${fmtDateTime(n.updated)}`}</small>
                    <div className={css.noteActions}>
                      {i >= 0 ? <button type="button" onClick={() => onLocate(n)} aria-label={`Định vị ghi chú ${day}`} className={css.link}>Định vị</button> : <span className={css.small}>Cũ hơn dữ liệu trên biểu đồ</span>}
                      <button type="button" onClick={() => onEdit(n)} aria-label={`Sửa ghi chú ${day}`} className={css.link}>Sửa</button>
                      <button type="button" onClick={() => notes.remove(n)} aria-label={`Xóa ghi chú ${day}`} className={css.link}>Xóa</button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </>
        )}
    </>
  );
}

/** Lựa chọn hiện ghi chú, mở từ nút Ghi chú ở hàng công cụ biểu đồ. */
export function NotesMenu({ notes, onClose }: { notes: ChartNotes; onClose: () => void }) {
  const count = notes.list.length;
  const run = (go: () => void) => () => { go(); onClose(); };
  return (
    <div role="group" aria-label="Hiện ghi chú" className={cx(css.popover, css.notesMenu)}>
      {notes.status === "error" && <><p role="alert">Chưa tải được ghi chú.</p><button type="button" onClick={run(notes.reload)}>Thử lại</button></>}
      <button type="button" aria-pressed={notes.shown} onClick={run(() => notes.setShown(!notes.shown))}>{notes.shown ? "Ẩn hết" : "Hiện ghi chú"}</button>
      <button type="button" disabled={!count} onClick={run(() => notes.collapseAll(false))}>Mở hết</button>
      <button type="button" disabled={!count} onClick={run(() => notes.collapseAll(true))}>Thu gọn hết</button>
    </div>
  );
}

const never = () => () => {};

/** Dòng báo ngắn ở đáy màn hình, kèm Hoàn tác khi vừa xóa. Nằm ngoài khung trang để thấy được ở cả tab Ghi chú lẫn chế độ tập trung. */
export function NoteToast({ message, onClose }: { message: NoteMessage | null; onClose: () => void }) {
  // Vùng đọc cho trình đọc màn hình luôn có sẵn, chỉ thay chữ: vùng vừa hiện cùng lúc với nội dung thường không được đọc
  const mounted = useSyncExternalStore(never, () => true, () => false);
  if (!mounted) return null;
  return createPortal(
    <>
      <p role="status" className="sr-only">{message?.text}</p>
      {message && <Toast key={message.n} message={message} onClose={onClose} />}
    </>, document.body);
}

function Toast({ message, onClose }: { message: NoteMessage; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const actionRef = useRef<HTMLButtonElement>(null);
  const { focus } = message;
  useEffect(() => {
    if (focus && (!document.activeElement || document.activeElement === document.body)) actionRef.current?.focus({ preventScroll: true });
  }, [focus]);
  useEffect(() => {
    let timer = setTimeout(tick, MESSAGE_MS);
    function tick() {
      // Đang trỏ vào hoặc đang ở đây bằng bàn phím thì chưa đóng
      const box = ref.current;
      if (box?.matches(":hover") || box?.querySelector(":focus-visible")) timer = setTimeout(tick, 2_000);
      else onClose();
    }
    return () => clearTimeout(timer);
  }, [onClose]);
  /** Dòng báo sắp biến mất: đưa bàn phím về biểu đồ. */
  const leave = (go: () => void) => () => { document.querySelector<HTMLElement>("[data-chart-box]")?.focus({ preventScroll: true }); onClose(); go(); };
  return (
    <div ref={ref} role="group" aria-label="Thông báo ghi chú và nét vẽ" className={css.noteToast}>
      <span>{message.text}</span>
      {message.action && <button ref={actionRef} type="button" onClick={leave(message.action.run)} className={css.link}>{message.action.label}</button>}
      <button type="button" aria-label="Đóng thông báo" onClick={leave(() => {})}><ProIcon name="close" size={14} /></button>
    </div>
  );
}
