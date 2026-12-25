"use client";

// Đầu khung kết quả: số mã khớp bộ lọc ở từng phiên quét (mỗi cột là nút xem danh sách phiên đó) và mã mới khớp, không còn khớp so với
// phiên liền trước. Chiều cao cố định ở mọi trạng thái (đang tải, lỗi, chưa có phiên trước) nên bảng bên dưới không nhảy.
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { fmtDate, fmtDateShort, fmtInt } from "@/lib/format";
import type { Moves } from "@/lib/screenerHistory";
import { useMedia } from "./useMedia";
import { useSize } from "./useSize";

/** Dải tổng kết: từ 640px một hàng (số mã khớp, lịch sử, mã mới khớp); điện thoại thì các phần nối tiếp nhau để thanh trên cùng vẫn ghim được. */
export const STRIP = "flex-none max-sm:contents sm:flex sm:h-20 sm:border-b sm:border-line";
const CHART = "flex h-20 min-w-0 flex-1 flex-col justify-end gap-1 px-4 pb-2 max-sm:flex-none";
const MOVES = "relative flex h-20 flex-none flex-col justify-center gap-1 px-4 text-xs sm:w-[252px] min-[1240px]:w-[324px] max-sm:h-[76px] max-sm:border-y max-sm:border-line";
const LINK = "h-7 cursor-pointer rounded-md px-2 font-semibold text-attn hover:bg-raised max-sm:h-10";

export interface HistoryColumn {
  asOf: string;
  count: number;
  /** Quét bằng bộ quy tắc Wyckoff khác lượt mới nhất và bộ lọc đang dùng điều kiện Wyckoff */
  oldRules: boolean;
}

export function HistoryStripSkeleton() {
  return (
    <>
      <div aria-hidden="true" className={CHART}><Skeleton className="h-10 w-full" /><span className="flex h-4 items-center"><Skeleton className="h-3 w-48 max-w-full" /></span></div>
      <div aria-hidden="true" className={MOVES}><Skeleton className="h-4 w-4/5" /><Skeleton className="mt-2 h-4 w-3/5" /></div>
    </>
  );
}

function HistoryChart({ columns, shown, onPick }: { columns: HistoryColumn[]; shown: string; onPick: (asOf: string) => void }) {
  const [ref, { w }] = useSize<HTMLDivElement>();
  const [at, setAt] = useState<string | null>(null);
  // Mỗi cột rộng tối thiểu 14px (màn cảm ứng 20px) để bấm được; khung hẹp thì hiện các phiên gần nhất, luôn gồm phiên đang xem. Hai nút ở
  // hai đầu và phím ← → Home End dời cửa sổ tới các phiên còn lại.
  const touch = useMedia("(pointer: coarse)");
  const fit = Math.max(8, Math.floor(w / (touch ? 20 : 14)));
  const last = Math.max(0, columns.length - fit);
  const at0 = columns.findIndex((c) => c.asOf === shown);
  const [moved, setMoved] = useState<{ shown: string; start: number } | null>(null);
  const start = Math.min(last, moved?.shown === shown ? moved.start : at0 < 0 || at0 >= last ? last : Math.max(0, at0 + 1 - fit));
  const view = columns.slice(start, start + fit);
  const moveTo = (to: number) => setMoved({ shown, start: Math.max(0, Math.min(last, to)) });
  const bars = useRef<HTMLDivElement>(null);
  const focusDay = useRef<string | null>(null);
  useEffect(() => {
    if (!focusDay.current) return;
    bars.current?.querySelector<HTMLElement>(`[data-day="${focusDay.current}"]`)?.focus();
    focusDay.current = null;
  }, [start]);
  const max = Math.max(1, ...view.map((c) => c.count));
  const hover = view.find((c) => c.asOf === at);
  const old = view.some((c) => c.oldRules);
  const current = view.some((c) => c.asOf === shown) ? shown : view[view.length - 1].asOf;
  function onKeyDown(e: React.KeyboardEvent<HTMLButtonElement>) {
    const i = columns.findIndex((c) => c.asOf === e.currentTarget.dataset.day);
    const to = e.key === "ArrowLeft" ? i - 1 : e.key === "ArrowRight" ? i + 1 : e.key === "Home" ? 0 : e.key === "End" ? columns.length - 1 : null;
    if (to == null) return;
    e.preventDefault();
    if (!columns[to]) return;
    if (to >= start && to < start + view.length) return bars.current?.querySelector<HTMLElement>(`[data-day="${columns[to].asOf}"]`)?.focus();
    focusDay.current = columns[to].asOf;                    // cột ngoài cửa sổ: dời cửa sổ rồi mới có nút để focus
    moveTo(to < start ? to : to + 1 - fit);
  }
  return (
    <div ref={bars} className={CHART}>
      <div ref={ref} role="group" aria-label={`Số mã khớp bộ lọc qua ${columns.length} phiên quét`} className="flex h-10 items-stretch" onPointerLeave={() => setAt(null)}>
        {w > 0 && view.map((c) => (
          <button key={c.asOf} type="button" data-day={c.asOf} aria-pressed={c.asOf === shown} tabIndex={c.asOf === current ? 0 : -1} onClick={() => { setMoved({ shown: c.asOf, start }); onPick(c.asOf); }} onKeyDown={onKeyDown}
            onPointerEnter={() => setAt(c.asOf)} onFocus={() => setAt(c.asOf)} onBlur={() => setAt(null)}
            aria-label={`Phiên ${fmtDate(c.asOf)}: ${fmtInt(c.count)} mã${c.oldRules ? ", quy tắc Wyckoff cũ" : ""}`}
            className="group/bar flex min-w-0 flex-1 cursor-pointer items-end justify-center rounded-t-[4px] px-[1.5px] hover:bg-raised focus-visible:outline-2 focus-visible:outline-attn">
            <span className={cx("block w-full max-w-[26px] rounded-t-[3px]",
              c.oldRules ? cx("border border-b-0 border-dashed", c.asOf === shown ? "border-attn bg-attn-soft" : "border-faint group-hover/bar:border-fg-2")
                : c.asOf === shown ? "bg-attn" : "bg-faint/55 group-hover/bar:bg-muted")} style={{ height: `max(2px, ${(c.count / max) * 100}%)` }} />
          </button>
        ))}
      </div>
      <p className="m-0 flex h-4 items-center justify-between gap-3 text-xs whitespace-nowrap text-muted tabular-nums">
        {start > 0 ? <button type="button" aria-label="Các phiên trước đó" onClick={() => moveTo(start - fit + 1)} className={cx(EDGE, "-ml-1")}><ChevronLeft aria-hidden="true" className="size-3.5" />{fmtDateShort(view[0].asOf)}</button>
          : <span>{fmtDateShort(view[0].asOf)}</span>}
        <span className="min-w-0 truncate" title={old ? "Cột nét đứt là phiên quét bằng bộ quy tắc Wyckoff cũ, chỉ nên so tham khảo." : undefined}>
          {hover ? <><b className="font-semibold text-fg">{fmtInt(hover.count)} mã</b> phiên {fmtDate(hover.asOf)}{hover.oldRules && ", quy tắc cũ"}</>
            : old ? "Số mã khớp từng phiên, nét đứt là quy tắc cũ" : "Số mã khớp từng phiên quét"}
        </span>
        {start < last ? <button type="button" aria-label="Các phiên sau đó" onClick={() => moveTo(start + fit - 1)} className={cx(EDGE, "-mr-1")}>{fmtDateShort(view[view.length - 1].asOf)}<ChevronRight aria-hidden="true" className="size-3.5" /></button>
          : <span>{fmtDateShort(view[view.length - 1].asOf)}</span>}
      </p>
    </div>
  );
}

/** Ngày ở hai đầu biểu đồ khi còn phiên chưa hiện: vùng bấm rộng hơn chữ, không đổi chiều cao dòng. */
const EDGE = "relative inline-flex h-4 flex-none cursor-pointer items-center rounded text-fg-2 before:absolute before:-inset-x-2 before:-inset-y-1.5 hover:text-attn focus-visible:outline-2 focus-visible:outline-attn";
const CHIP = "h-6 flex-none cursor-pointer rounded-[5px] bg-raised px-1.5 text-xs font-semibold hover:text-attn focus-visible:outline-2 focus-visible:outline-attn max-sm:h-8 max-sm:px-2";

/** Các mã không đủ chỗ: nút +N mở danh sách đầy đủ. */
function More({ symbols, hidden, label, out, onOpen }: { symbols: string[]; hidden: number; label: string; out?: boolean; onOpen: (symbol: string, keyboard: boolean) => void }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLSpanElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    // Bắt trước các phím tắt của trang: Escape ở đây chỉ đóng danh sách này
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); setOpen(false); } };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", key, true);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", key, true);
    };
  }, [open]);
  return (
    <span ref={box} className="flex-none" onBlur={(e) => { if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}>
      <button ref={button} type="button" aria-expanded={open} aria-label={`Xem cả ${symbols.length} mã ${label}`} onClick={() => setOpen(!open)} className={cx(CHIP, "bg-transparent! text-muted tabular-nums")}>+{hidden}</button>
      {open && (
        <span className="absolute top-full right-4 z-20 -mt-1 flex max-h-56 w-[232px] flex-col gap-2 overflow-y-auto rounded-lg border border-line-strong bg-raised p-3 shadow-lg scroll-thin">
          <span className="text-xs text-muted">{fmtInt(symbols.length)} mã {label}</span>
          <span className="flex flex-wrap gap-1">
            {symbols.map((s) => <button key={s} type="button" onClick={(e) => { button.current?.focus(); setOpen(false); onOpen(s, e.detail === 0); }} className={cx(CHIP, "bg-surface!", out ? "text-muted" : "text-fg")}>{s}</button>)}
          </span>
        </span>
      )}
    </span>
  );
}

function MoveRow({ title, label, symbols, out, room, onOpen }: { title: string; label: string; symbols: string[]; out?: boolean; room: number; onOpen: (symbol: string, keyboard: boolean) => void }) {
  // Chừa chỗ cho nút +N khi không đủ chỗ cho mọi mã
  const fit = symbols.length <= room ? symbols.length : Math.max(1, room - 1);
  return (
    <div className="flex h-6 items-center gap-1 max-sm:h-8">
      <span className={cx("w-[82px] flex-none tabular-nums", out ? "text-muted" : "text-fg-2")}>{title}{symbols.length > 0 && <b className="ml-1 font-semibold text-fg">{fmtInt(symbols.length)}</b>}</span>
      {symbols.length ? (
        <>
          <ul aria-label={`Mã ${label}`} className="m-0 flex list-none gap-1 p-0">
            {symbols.slice(0, fit).map((s) => <li key={s} className="flex"><button type="button" onClick={(e) => onOpen(s, e.detail === 0)} className={cx(CHIP, out ? "text-muted" : "text-fg")}>{s}</button></li>)}
          </ul>
          {fit < symbols.length && <More symbols={symbols} hidden={symbols.length - fit} label={label} out={out} onOpen={onOpen} />}
        </>
      ) : <span className="text-faint">không có</span>}
    </div>
  );
}

export function HistoryStrip({ columns, failed, onRetry, shown, moves, note, onPick, onOpen }: {
  /** null: đang tải */
  columns: HistoryColumn[] | null;
  failed: boolean;
  onRetry: () => void;
  /** Phiên đang xem (đang tải thì là phiên vừa bấm) */
  shown: string;
  moves: Moves | null;
  /** Lý do không có `moves` */
  note: string;
  onPick: (asOf: string) => void;
  onOpen: (symbol: string, keyboard: boolean) => void;
}) {
  const [ref, { w }] = useSize<HTMLDivElement>();
  if (failed) {
    return (
      <div role="alert" className="flex h-20 min-w-0 flex-1 flex-wrap content-center items-center gap-x-1 px-4 text-xs text-muted max-sm:h-[156px] max-sm:flex-none max-sm:border-b max-sm:border-line">
        Không tải được số mã khớp của các phiên trước.<button type="button" onClick={onRetry} className={LINK}>Thử lại</button>
      </div>
    );
  }
  if (!columns) return <HistoryStripSkeleton />;
  // Mỗi mã khoảng 44px, nhãn đầu hàng 86px, lề hai bên 32px
  const room = Math.max(2, Math.floor((w - 32 - 86) / 44));
  return (
    <>
      {columns.length > 1 ? <HistoryChart columns={columns} shown={shown} onPick={onPick} />
        : <p className={cx(CHART, "m-0 justify-center! text-xs text-muted")}>Mới có một phiên quét. Từ phiên sau, số mã khớp từng phiên hiện ở đây.</p>}
      <div ref={ref} className={MOVES}>
        {moves ? (
          <>
            <MoveRow title="Mới khớp" label="mới khớp so với phiên trước" symbols={moves.entered} room={room} onOpen={onOpen} />
            <MoveRow title="Không còn" label="không còn khớp so với phiên trước" symbols={moves.left} room={room} out onOpen={onOpen} />
          </>
        ) : <p className="m-0 leading-[1.45] text-muted">{note}</p>}
      </div>
    </>
  );
}
