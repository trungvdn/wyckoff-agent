"use client";

// Chip trạng thái dữ liệu duy nhất của Vĩ mô Thế giới V1.1: "● Đồng bộ 18/12/2026 · 22/22 đúng lịch ⓘ" trên hàng tiêu đề
// trang (gộp hai dòng "Số liệu công bố đến…" và "Cập nhật đến… · X/Y chỉ số khả dụng" của V1.0). Bấm mở bảng từng chỉ
// số: ngày quan sát, ngày công bố, nguồn, tần suất và một trong năm trạng thái. Dữ liệu chậm không dùng màu xanh.
// Trạng thái do server tính (wyckoff/macro_view.py `data_status`); ở đây chỉ gộp lý do thành nhóm hiển thị.
import { Info, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { cx } from "@/components/ui/Card";
import { fmtDate } from "@/lib/format";
import { REASON_HINT } from "@/lib/macro";
import { worldPeriod } from "@/lib/macroWorld";
import type { MacroDataReason, MacroDataStatus } from "@/lib/types";

type Health = "ok" | "waiting" | "late" | "broken" | "empty";
const HEALTH: Record<Health, { label: string; dot: string; text: string }> = {
  ok: { label: "Đúng lịch", dot: "bg-macro", text: "text-fg-2" },
  waiting: { label: "Chờ công bố", dot: "bg-muted", text: "text-fg-2" },
  late: { label: "Chậm cập nhật", dot: "bg-notice-warn", text: "text-notice-warn" },
  broken: { label: "Gián đoạn", dot: "bg-neg", text: "text-neg" },
  empty: { label: "Thiếu dữ liệu", dot: "bg-faint", text: "text-muted" },
};
const ORDER: Health[] = ["broken", "late", "empty", "waiting", "ok"];
const REASON_HEALTH: Record<MacroDataReason, Health> = {
  on_time: "ok", effective: "ok", awaiting_source: "waiting",
  source_pending: "late", manual_pending: "late",
  sync_failed: "broken", source_blocked: "broken", sync_partial: "broken",
  no_data: "empty",
};
const FREQ_LABEL: Record<string, string> = { D: "Ngày", M: "Tháng", Q: "Quý" };

export function WorldStatus({ status, updated, onPick }: {
  status: MacroDataStatus; updated: string | null; onPick: (k: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); btn.current?.focus(); } };
    const onDown = (e: PointerEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => { document.removeEventListener("keydown", onKey); document.removeEventListener("pointerdown", onDown); };
  }, [open]);

  const rows = useMemo(() => status.items.map((i) => ({
    ...i, health: (i.state === "empty" || !i.period ? "empty" : i.reason ? REASON_HEALTH[i.reason] : "ok") as Health,
  })).sort((a, b) => ORDER.indexOf(a.health) - ORDER.indexOf(b.health)), [status.items]);
  const count = (h: Health) => rows.filter((r) => r.health === h).length;
  const bad = count("broken") + count("late");
  const total = status.total + status.empty;
  // Kỳ quan sát mới nhất theo từng tần suất: "22/22" là độ phủ, không có nghĩa mọi chỉ số cùng một ngày số liệu.
  const latest = (["D", "M", "Q"] as const).flatMap((f) => {
    const ps = rows.filter((r) => r.freq === f && r.period).map((r) => r.period!).sort();
    return ps.length ? [{ f, period: ps[ps.length - 1], n: ps.length }] : [];
  });

  return (
    <div ref={box} className="relative">
      <button ref={btn} type="button" aria-expanded={open} aria-haspopup="dialog" onClick={() => setOpen((v) => !v)}
        aria-label={`Đồng bộ ${updated ? fmtDate(updated) : "—"}, ${count("ok")}/${total} chỉ số đúng lịch công bố${bad ? `, ${bad} chỉ số chậm hoặc gián đoạn` : ""}. Xem ngày quan sát từng chỉ số`}
        title="Ngày hệ thống đồng bộ và số chỉ số có kỳ mới nhất đúng lịch công bố. Mỗi chỉ số có ngày quan sát riêng."
        className={cx("inline-flex h-8 cursor-pointer items-center gap-2 rounded-full border px-3 text-[13px] whitespace-nowrap tabular-nums transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-macro",
          bad ? "border-notice-warn/40 text-notice-warn hover:bg-notice-warn/10" : "border-line-strong text-fg-2 hover:bg-raised")}>
        <span aria-hidden="true" className={cx("size-2 rounded-full", bad ? "bg-notice-warn" : "bg-macro")} />
        {/* Điện thoại: "22/22 đúng lịch · 18/12" (ngày đủ năm trong bảng chi tiết và nhãn đọc màn hình) */}
        <span className="max-sm:order-2"><span className="text-muted max-sm:hidden">Đồng bộ </span>
          {updated ? <><span className="max-sm:hidden">{fmtDate(updated)}</span><span className="sm:hidden">{fmtDate(updated).slice(0, 5)}</span></> : "—"}</span>
        <span aria-hidden="true" className="text-faint max-sm:order-1">·</span>
        <span>{count("ok")}/{total} <span className="text-muted">đúng lịch</span></span>
        <Info aria-hidden="true" className="size-3.5 opacity-70 max-sm:order-3" />
      </button>
      {open && (
        <div role="dialog" aria-label="Tình trạng dữ liệu vĩ mô thế giới"
          className="absolute top-full right-0 z-40 mt-2 flex max-h-[70vh] max-sm:right-auto max-sm:left-0 w-[min(760px,calc(100vw-24px))] flex-col overflow-hidden rounded-lg border border-line-strong bg-surface shadow-2xl motion-safe:animate-macro-panel-in">
          <div className="flex items-start justify-between gap-3 border-b border-line px-4 py-3">
            <div className="flex flex-col gap-1">
              <span className="text-sm font-semibold text-fg">Tình trạng dữ liệu</span>
              <span className="text-xs text-fg-2 tabular-nums">
                Đồng bộ {updated ? fmtDate(updated) : "—"} · kỳ quan sát mới nhất:{" "}
                {latest.length ? latest.map((x) => `${worldPeriod(x.period, x.f)} (${FREQ_LABEL[x.f].toLowerCase()}, ${x.n} chỉ số)`).join(", ") : "—"}
              </span>
              <span className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted tabular-nums">
                {ORDER.slice().reverse().map((h) => count(h) > 0 && (
                  <span key={h} className="inline-flex items-center gap-1">
                    <span aria-hidden="true" className={cx("size-1.5 rounded-full", HEALTH[h].dot)} />{HEALTH[h].label} {count(h)}
                  </span>
                ))}
              </span>
            </div>
            <button type="button" aria-label="Đóng" onClick={() => setOpen(false)}
              className="grid size-7 cursor-pointer place-items-center rounded text-muted hover:bg-raised hover:text-fg focus-visible:outline-2 focus-visible:outline-macro">
              <X className="size-4" aria-hidden="true" />
            </button>
          </div>
          <div className="scroll-thin overflow-auto">
            <table className="w-full border-collapse text-left text-xs tabular-nums">
              <thead className="sticky top-0 bg-sunken text-muted">
                <tr>
                  <th scope="col" className="px-4 py-2 font-medium">Chỉ số</th>
                  <th scope="col" className="px-3 py-2 font-medium">Ngày quan sát</th>
                  <th scope="col" className="px-3 py-2 font-medium max-sm:hidden">Ngày lưu số</th>
                  <th scope="col" className="px-3 py-2 font-medium max-md:hidden">Nguồn</th>
                  <th scope="col" className="px-3 py-2 font-medium max-sm:hidden">Tần suất</th>
                  <th scope="col" className="px-4 py-2 font-medium">Trạng thái</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((i) => (
                  <tr key={i.key} className="border-t border-line align-top">
                    <td className="px-4 py-2">
                      <button type="button" disabled={i.health === "empty"} onClick={() => { setOpen(false); onPick(i.key); }}
                        className="cursor-pointer text-left font-medium text-fg hover:text-macro hover:underline focus-visible:outline-2 focus-visible:outline-macro disabled:cursor-default disabled:text-muted disabled:no-underline">
                        {i.name}
                      </button>
                    </td>
                    <td className="px-3 py-2 text-fg-2">{i.period ? worldPeriod(i.period, i.freq) : "—"}</td>
                    <td className="px-3 py-2 text-fg-2 max-sm:hidden">{i.published ? fmtDate(i.published) : "—"}</td>
                    <td className="px-3 py-2 text-fg-2 max-md:hidden">{i.source ?? "—"}</td>
                    <td className="px-3 py-2 text-fg-2 max-sm:hidden">{FREQ_LABEL[i.freq] ?? i.freq}</td>
                    <td className="px-4 py-2" title={i.reason ? REASON_HINT[i.reason] : undefined}>
                      <span className={cx("inline-flex items-center gap-1.5 font-medium", HEALTH[i.health].text)}>
                        <span aria-hidden="true" className={cx("size-1.5 shrink-0 rounded-full", HEALTH[i.health].dot)} />
                        {HEALTH[i.health].label}
                      </span>
                      {i.health !== "ok" && i.expected && <span className="mt-0.5 block text-faint">kỳ sau khoảng {fmtDate(i.expected)}</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="m-0 border-t border-line px-4 py-2 text-xs text-muted">
            Ngày lưu số là ngày hệ thống đồng bộ từ FRED, có thể muộn hơn giờ công bố gốc. Chỉ số chậm vẫn hiện số kỳ gần nhất kèm nhãn.
          </p>
        </div>
      )}
    </div>
  );
}
