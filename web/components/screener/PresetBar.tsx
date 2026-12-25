"use client";

// Sáu bộ lọc có sẵn để bắt đầu nhanh: tên chỉ nói điều kiện, kèm số mã đang khớp và chênh lệch với phiên quét trước. Từ 1024px một hàng, máy tính bảng 3 cột 2
// hàng, điện thoại vuốt ngang (cột 164px nên luôn ló một phần cột kế tiếp).
import { useEffect, useMemo, useRef } from "react";
import { cx } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { fmtInt } from "@/lib/format";
import { PRESETS, canon, matches, needsRules, type Filters, type Preset } from "@/lib/screener";
import { comparable, countMatches, type HistorySession } from "@/lib/screenerHistory";
import { smaText } from "@/lib/screenerText";
import type { ScanRow } from "@/lib/types";

// Dùng chung với khung chờ, để hai bên luôn cùng chiều cao dù tên bộ lọc xuống dòng ở bề rộng nào
const GRID = "relative grid flex-none grid-cols-6 overflow-hidden rounded-xl border border-line bg-surface sm:max-lg:grid-cols-3 max-sm:-mx-4 max-sm:grid-cols-[repeat(6,164px)] max-sm:overflow-x-auto max-sm:no-scrollbar max-sm:rounded-none max-sm:border-x-0";
const TITLE = "text-[13px] leading-[1.3] font-medium text-balance text-fg";
const COUNT = "mt-auto truncate text-[12.5px] text-muted tabular-nums";
const cell = (i: number) => cx("relative flex min-w-0 flex-col gap-0.5 px-3.5 pt-2.5 pb-2.5 text-left", i > 0 && "border-l border-line", i === 3 && "sm:max-lg:border-l-0", i > 2 && "sm:max-lg:border-t");

/** Khung chờ: tên bộ lọc vẫn nằm trong bố cục nhưng ẩn, vạch chờ phủ lên trên. */
export function PresetBarSkeleton() {
  return (
    <div aria-hidden="true" className={GRID}>
      {PRESETS.map((p, i) => (
        <div key={p.id} className={cell(i)}>
          <span className={cx(TITLE, "invisible")}>{smaText(p.title, [50, 200])}</span>
          <span className={cx(COUNT, "invisible")}><b className="font-semibold">0</b> mã</span>
          <Skeleton className="absolute top-3 left-3.5 h-3.5 w-3/5" />
          <Skeleton className="absolute bottom-3 left-3.5 h-3 w-12" />
        </div>
      ))}
    </div>
  );
}

/** Chỗ hẹp thì bỏ phần "so với phiên trước", giữ số. */
function Diff({ n }: { n: number | null }) {
  if (n == null) return null;
  if (!n) return <>, như phiên trước</>;
  return <>, {n > 0 ? "thêm" : "bớt"} {fmtInt(Math.abs(n))}<span className="sm:max-lg:inline min-[1320px]:inline hidden"> so với phiên trước</span></>;
}

export function PresetBar({ rows, now: session, before, filters, sma, onPick }: {
  rows: ScanRow[];
  /** Phiên đang xem và phiên quét liền trước trong lịch sử; null khi chưa tải xong hoặc không có */
  now: HistorySession | null;
  before: HistorySession | null;
  filters: Filters;
  sma: [number, number];
  onPick: (p: Preset) => void;
}) {
  const counts = useMemo(() => PRESETS.map((p) => rows.filter((r) => matches(r, p.filters)).length), [rows]);
  // Bộ có điều kiện Wyckoff mà hai phiên quét bằng hai bộ quy tắc khác nhau thì không ghi chênh lệch
  const diffs = useMemo(() => PRESETS.map((p, i) => (session && before && comparable(session, before, needsRules(p.filters)) ? counts[i] - countMatches(before.rows, (r) => matches(r, p.filters)) : null)), [counts, session, before]);
  const now = canon(filters);
  const on = PRESETS.findIndex((p) => canon(p.filters) === now);
  // Vuốt ngang: đưa bộ đang chọn vào tầm nhìn, không cuộn trang
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current, item = el?.children[on] as HTMLElement | undefined;
    if (!el || !item || el.scrollWidth <= el.clientWidth) return;
    if (item.offsetLeft < el.scrollLeft || item.offsetLeft + item.offsetWidth > el.scrollLeft + el.clientWidth) el.scrollLeft = item.offsetLeft - 16;
  }, [on]);
  return (
    <div ref={box} role="group" aria-label="Bộ lọc có sẵn" className={GRID}>
      {PRESETS.map((p, i) => (
        <button key={p.id} type="button" aria-pressed={i === on} onClick={() => onPick(p)}
          className={cx(cell(i), "cursor-pointer transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-attn", i === on ? "bg-attn-soft" : "hover:bg-raised")}>
          <span className={TITLE}>{smaText(p.title, sma)}</span>
          <span className={COUNT}><b className="font-semibold text-fg">{fmtInt(counts[i])}</b> mã<Diff n={diffs[i]} /></span>
          {i === on && <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-0.5 bg-attn" />}
        </button>
      ))}
    </div>
  );
}
