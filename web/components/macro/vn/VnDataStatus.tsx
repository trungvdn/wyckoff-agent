"use client";

// Tình trạng dữ liệu của trang Vĩ mô Việt Nam (V4 18/12/2026): một chip tổng hợp ở hàng tab ("Đúng lịch 7/10"), bấm mở
// bảng từng chỉ số: kỳ mới nhất, nguồn, lần đồng bộ gần nhất, lý do chậm và kỳ tiếp theo dự kiến. Số liệu do server
// tính (wyckoff/macro_view.py `data_status`); lỗi thô của job không gửi xuống trình duyệt.
import { Info, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cx } from "@/components/ui/Card";
import { fmtDate } from "@/lib/format";
import { REASON_HINT, REASON_LABEL, macroPeriodShort } from "@/lib/macro";
import type { MacroDataStatus } from "@/lib/types";

const FREQ_LABEL: Record<string, string> = { D: "Ngày", M: "Tháng", Q: "Quý" };

const fmtRun = (iso: string | null | undefined) => {
  if (!iso) return "—";
  const d = fmtDate(iso.slice(0, 10));
  return iso.length > 10 ? `${iso.slice(11, 16)} ${d}` : d;
};

/** `label` (trang Thế giới): chip ghi "Cập nhật đến … · X/Y chỉ số khả dụng" thay cho "Dữ liệu đúng lịch X/Y"; không truyền
 *  thì giữ nguyên như trang Việt Nam. */
export function DataStatusChip({ status, onPick, label }: { status: MacroDataStatus; onPick: (k: string) => void; label?: string }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  // đúng lịch, chờ nguồn (độ trễ dài), chậm: ba nhóm tách nhau, tổng bằng số chỉ số có số (V5.1)
  const waiting = status.waiting ?? 0;
  const late = status.late ?? status.total - status.on_time - waiting;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); btn.current?.focus(); } };
    const onDown = (e: PointerEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => { document.removeEventListener("keydown", onKey); document.removeEventListener("pointerdown", onDown); };
  }, [open]);

  const rows = [...status.items].filter((i) => i.state !== "empty")
    .sort((a, b) => Number(a.reason === "on_time" || a.reason === "effective") - Number(b.reason === "on_time" || b.reason === "effective"));

  return (
    <div ref={box} className="relative">
      <button ref={btn} type="button" aria-expanded={open} aria-haspopup="dialog" onClick={() => setOpen((v) => !v)}
        className={cx("inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium whitespace-nowrap tabular-nums transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-macro",
          late ? "border-notice-warn/40 bg-notice-warn/10 text-notice-warn hover:bg-notice-warn/15" : "border-line-strong text-fg-2 hover:bg-raised")}>
        <span aria-hidden="true" className={cx("size-1.5 rounded-full", late ? "bg-notice-warn" : "bg-macro")} />
        {label ? (
          <>
            <span className="max-sm:sr-only">{label} ·</span> {status.total}/{status.total + status.empty}
            <span className="max-sm:sr-only">chỉ số khả dụng</span>
            {late > 0 && <span className="text-fg-2 max-sm:hidden">· {late} chậm</span>}
            <Info aria-hidden="true" className="size-3.5 opacity-70" />
          </>
        ) : (
          <>
            <span className="max-sm:sr-only">Dữ liệu đúng lịch</span> {status.on_time}/{status.total}
            <span className="sm:hidden sr-only">chỉ số đúng lịch</span>
            {waiting > 0 && <span className="text-fg-2 max-sm:hidden">· {waiting} chờ nguồn</span>}
            {late > 0 && <span className="text-fg-2 max-sm:hidden">· {late} chậm</span>}
          </>
        )}
      </button>
      {open && (
        <div role="dialog" aria-label="Tình trạng dữ liệu vĩ mô"
          className="absolute top-full right-0 z-40 mt-2 flex max-h-[70vh] w-[min(720px,calc(100vw-24px))] flex-col overflow-hidden rounded-lg border border-line-strong bg-surface shadow-2xl motion-safe:animate-macro-panel-in">
          <div className="flex items-start justify-between gap-3 border-b border-line px-4 py-3">
            <div className="flex flex-col gap-0.5">
              <span className="text-sm font-semibold text-fg">Tình trạng dữ liệu</span>
              <span className="text-xs text-muted">
                {status.on_time}/{status.total} chỉ số đúng lịch{waiting ? ` · ${waiting} đang chờ nguồn công bố` : ""}{late ? ` · ${late} chậm hoặc lỗi đồng bộ` : ""}
                {status.empty ? ` · ${status.empty} chỉ số chưa có số liệu` : ""}
              </span>
            </div>
            <button type="button" aria-label="Đóng" onClick={() => setOpen(false)}
              className="grid size-7 cursor-pointer place-items-center rounded text-muted hover:bg-raised hover:text-fg focus-visible:outline-2 focus-visible:outline-macro">
              <X className="size-4" aria-hidden="true" />
            </button>
          </div>
          <div className="overflow-auto">
            <table className="w-full border-collapse text-left text-xs tabular-nums">
              <thead className="sticky top-0 bg-sunken text-muted">
                <tr>
                  <th scope="col" className="px-4 py-2 font-medium">Chỉ số</th>
                  <th scope="col" className="px-3 py-2 font-medium">Kỳ quan sát mới nhất</th>
                  {label && <th scope="col" className="px-3 py-2 font-medium max-sm:hidden">Tần suất</th>}
                  <th scope="col" className="px-3 py-2 font-medium max-sm:hidden">Nguồn</th>
                  <th scope="col" className="px-3 py-2 font-medium max-md:hidden">Đồng bộ gần nhất</th>
                  <th scope="col" className="px-3 py-2 font-medium">Tình trạng</th>
                  <th scope="col" className="px-4 py-2 font-medium max-md:hidden">Kỳ tiếp theo</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((i) => {
                  const ok = i.reason === "on_time" || i.reason === "effective";
                  const wait = i.reason === "awaiting_source";
                  return (
                    <tr key={i.key} className="border-t border-line align-top">
                      <td className="px-4 py-2">
                        <button type="button" onClick={() => { setOpen(false); onPick(i.key); }}
                          className="cursor-pointer text-left font-medium text-fg hover:text-macro hover:underline focus-visible:outline-2 focus-visible:outline-macro">
                          {i.name}
                        </button>
                      </td>
                      <td className="px-3 py-2 text-fg-2">
                        {i.period ? (i.freq === "D" ? fmtDate(i.period) : macroPeriodShort(i.period, i.freq)) : "—"}
                        {i.published && <span className="block text-faint">công bố {fmtDate(i.published)}</span>}
                      </td>
                      {label && <td className="px-3 py-2 text-fg-2 max-sm:hidden">{FREQ_LABEL[i.freq] ?? i.freq}</td>}
                      <td className="px-3 py-2 text-fg-2 max-sm:hidden">{i.source ?? "—"}{i.manual && <span className="block text-faint">nhập tay</span>}</td>
                      <td className="px-3 py-2 text-fg-2 max-md:hidden">
                        {i.manual ? <span className="text-faint">Không có job tự lấy</span> : (
                          <>
                            {fmtRun(i.sync?.last_run)}
                            {i.sync?.status && i.sync.status !== "ok" && (
                              <span className="block text-faint">lần thành công: {fmtRun(i.sync.last_ok)}</span>
                            )}
                          </>
                        )}
                      </td>
                      <td className="px-3 py-2">
                        <span title={i.reason ? REASON_HINT[i.reason] : undefined}
                          className={cx("inline-flex items-center gap-1 font-medium", ok || wait ? "text-fg-2" : "text-notice-warn")}>
                          <span aria-hidden="true" className={cx("size-1.5 shrink-0 rounded-full", ok ? "bg-macro" : wait ? "bg-muted" : "bg-notice-warn")} />
                          {i.reason ? REASON_LABEL[i.reason] : "—"}
                        </span>
                        {!ok && i.reason && <span className="mt-0.5 block max-w-56 text-faint">{REASON_HINT[i.reason]}</span>}
                        {wait && i.lag_days != null && <span className="mt-0.5 block text-faint">Độ trễ thường lệ khoảng {i.lag_days} ngày sau cuối kỳ</span>}
                        {i.history_n != null && i.history_n < 12 && (
                          <span className="mt-0.5 block text-faint">Thiếu dữ liệu lịch sử: mới có {i.history_n} kỳ</span>
                        )}
                      </td>
                      <td className="px-4 py-2 text-fg-2 max-md:hidden">
                        {i.next_period ? macroPeriodShort(i.next_period, i.freq === "D" ? "M" : i.freq) : "—"}
                        {i.expected && <span className="block text-faint">khoảng {fmtDate(i.expected)}</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="m-0 border-t border-line px-4 py-2 text-[11px] text-muted">
            Ngày kỳ tiếp theo là ước tính theo lịch công bố thường lệ của nguồn. Chỉ số chậm vẫn hiện số kỳ gần nhất kèm nhãn.
          </p>
        </div>
      )}
    </div>
  );
}
